import { expect, type Locator, type Page } from "@playwright/test";

import { SANDBOX_INSTITUTION_NAME, askBank, bankCompany, connectSandboxBank, fillInbox, mapSandboxAccount, type BankCompanyName, type BankTestCompany } from "@tests/e2e/bank-companies";
import { seedCompanies, test, type TestCompany } from "@tests/e2e/companies";

// The bank inbox (docs/parity/bank-transactions.md) against Plaid's sandbox:
// each test has a company of its own with Plaid on, connects the sandbox
// bank, maps Plaid Checking and fetches its transactions through gl-node,
// then works the inbox from the page. On gl-node 0.7.0: counts per account,
// the feed's own Posted entries, the Excluded tab and the bank's balance.

const SKIP_REASON = "Plaid's sandbox credentials aren't in .env (E2E_PLAID_CLIENT_ID, E2E_PLAID_SECRET)";

function companyFor(name: BankCompanyName): BankTestCompany {
  const company = bankCompany(name);
  test.skip(company === null, SKIP_REASON);
  return company as BankTestCompany;
}

type Waiting = { transactionId: string; date: string; payee: string | null; amount: { number: string } };

async function waitingOnNode(company: TestCompany): Promise<Waiting[]> {
  return ((await askBank(company, "{ bankInbox(first: 1000) { transactions { transactionId date payee amount { number } } } }")).bankInbox as { transactions: Waiting[] }).transactions;
}

async function bookedEntries(company: TestCompany): Promise<{ narration: string | null; links: string[]; postings: { account: string }[] }[]> {
  return (await askBank(company, '{ journal(account: "Assets:Bank:Checking", limit: 1000) { narration links postings { account } } }')).journal as { narration: string | null; links: string[]; postings: { account: string }[] }[];
}

/** A company whose inbox holds the sandbox's Plaid Checking transactions, and how many. */
async function filledCompany(name: BankCompanyName): Promise<{ company: BankTestCompany; count: number }> {
  const company = companyFor(name);
  const bank = await connectSandboxBank(company);
  await mapSandboxAccount(company, bank, "Plaid Checking", "Assets:Bank:Checking");
  return { company, count: await fillInbox(company, bank) };
}

async function openInbox(page: Page, company: TestCompany): Promise<Locator> {
  await seedCompanies(page, [company]);
  await page.goto("/app/banking");
  const inbox = page.getByRole("region", { name: "Bank inbox" });
  await expect(inbox).toBeVisible();
  return inbox;
}

async function chooseCategory(page: Page, field: Locator, account: string): Promise<void> {
  await field.click();
  await field.fill(account.split(" › ").at(-1) ?? account);
  await page.getByRole("listbox").getByRole("option", { name: new RegExp(`^${account}`) }).first().click();
}

test("the inbox lists the account's waiting transactions oldest first; Post books one to the category chosen", async ({ page }) => {
  const { company, count } = await filledCompany("inbox-post");
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/ledgers/") && request.method() === "POST") requests.push(request.url());
  });
  const inbox = await openInbox(page, company.writer);
  // A write key: the banks, the cards and the inbox in one request.
  await expect(inbox.locator("tbody tr").first()).toBeVisible();
  expect(requests).toHaveLength(1);
  await expect(inbox.getByRole("tab", { name: `Pending (${count})` })).toBeVisible();
  await expect(page.getByRole("listitem", { name: "Assets › Bank › Checking" }).getByLabel(`${count} waiting`)).toBeVisible();
  await expect(inbox.getByRole("navigation", { name: "Pages" })).toContainText(`1-${count} of ${count}`);

  // The bank's own balance leads the card, as gl-node read it from Plaid; hovering it says when.
  const banks = (await askBank(company.writer, "{ connectedBanks { accounts { ledgerAccount currentBalance { number } } } }")).connectedBanks as { accounts: { ledgerAccount: string | null; currentBalance: { number: string } | null }[] }[];
  const checking = banks[0].accounts.find((account) => account.ledgerAccount === "Assets:Bank:Checking");
  const card = page.getByRole("listitem", { name: "Assets › Bank › Checking" });
  const shownBalance = `Bank: $${Number(checking?.currentBalance?.number).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  await expect(card.getByText(shownBalance, { exact: true })).toBeVisible();
  await expect(card.getByText(/^Posted: /)).toBeVisible();
  await expect(card.getByRole("tooltip")).toHaveText(/^As of \d{2}\/\d{2}\/\d{4}, \d{1,2}:\d{2} [AP]M, from First Platypus Bank$/);

  const waiting = await waitingOnNode(company.writer);
  const rows = inbox.locator("tbody tr");
  await expect(rows).toHaveCount(count);
  const first = rows.first();
  // Oldest first, as gl-node lists them.
  const [year, month, day] = waiting[0].date.split("-");
  await expect(first.getByRole("cell").nth(1)).toHaveText(`${month}/${day}/${year}`);

  await first.getByRole("button", { name: /^Post / }).click();
  await expect(page.getByText("Select a category first")).toBeVisible();

  await chooseCategory(page, first.getByLabel(/^Category, /), "Office");
  await first.getByRole("button", { name: /^Post / }).click();
  await expect(page.getByText("Transaction posted")).toBeVisible();
  await expect(inbox.getByRole("tab", { name: `Pending (${count - 1})` })).toBeVisible();
  const [booked] = await bookedEntries(company.writer);
  expect(booked.links).toEqual([`plaid-${waiting[0].transactionId}`]);
  expect(booked.postings.map((posting) => posting.account).sort()).toEqual(["Assets:Bank:Checking", "Expenses:Office"]);

  // An entry written by hand to the same account isn't the feed's: Posted leaves it out.
  await askBank(company.writer, 'mutation { appendTransaction(input: { date: "2026-09-10", payee: "Petty", narration: "By hand", postings: [{ account: "Expenses:Office", amount: { number: "5", currency: "USD" } }, { account: "Assets:Bank:Checking", amount: { number: "-5", currency: "USD" } }] }) { txid } }');
  await inbox.getByRole("tab", { name: "Posted" }).click();
  await expect(inbox.locator("tbody tr")).toHaveCount(1);
  await expect(inbox.locator("tbody tr").first()).toContainText("Expenses › Office");
});

/**
 * Starts the page signed in to `company` as a key `me` doesn't let open
 * accounts earlier (gl-node lists `openAccountEarlier` for every write key):
 * the field is taken out of what sign-in kept of `me`.
 */
async function seedWithoutOpenEarlier(page: Page, company: TestCompany): Promise<void> {
  await seedCompanies(page, [company]);
  await page.addInitScript(() => {
    const raw = window.sessionStorage.getItem("openledger:companies");
    if (raw === null) return;
    const state = JSON.parse(raw) as { companies: { keyHolder: { allowedFields: string[] } | null }[] };
    for (const each of state.companies) {
      if (each.keyHolder) each.keyHolder.allowedFields = each.keyHolder.allowedFields.filter((field) => field !== "openAccountEarlier");
    }
    window.sessionStorage.setItem("openledger:companies", JSON.stringify(state));
  });
}

function shortDate(date: string): string {
  return `${date.slice(5, 7)}/${date.slice(8, 10)}/${date.slice(0, 4)}`;
}

function todayIso(): string {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
}

async function openedOn(company: TestCompany, name: string): Promise<string | undefined> {
  return ((await askBank(company, "{ accounts { name openedOn } }")).accounts as { name: string; openedOn: string }[]).find((account) => account.name === name)?.openedOn;
}

test("for a key that may not open accounts earlier, one that opens after a row's date is greyed; a choice kept from before is refused in our words", async ({ page }) => {
  const { company, count } = await filledCompany("inbox-not-open");
  await seedWithoutOpenEarlier(page, company.writer);
  const opened = todayIso();
  await askBank(company.writer, `mutation { openAccount(name: "Income:Coding-Services", date: "${opened}", currencies: ["USD"]) }`);
  const waiting = await waitingOnNode(company.writer);
  expect(waiting[1].date < opened).toBe(true);
  // The second row's category was chosen before (kept for the browser session), as if the account had been open then.
  await page.addInitScript(
    ({ key, drafts }) => {
      if (window.sessionStorage.getItem(key) === null) window.sessionStorage.setItem(key, JSON.stringify(drafts));
    },
    { key: `newgl:bank-inbox-drafts:${company.writer.nodeUrl}|${company.writer.ledgerName}`, drafts: { [waiting[1].transactionId]: { account: "Income:Coding-Services", memo: "" } } }
  );
  const inbox = await openInbox(page, company.writer);
  const rows = inbox.locator("tbody tr");
  await expect(rows).toHaveCount(count);

  const field = rows.first().getByLabel(/^Category, /);
  await field.click();
  const list = page.getByRole("listbox");
  // Its type on the right (its root here: it was opened without one); when it opens, in its tooltip.
  const coding = list.getByRole("option", { name: "Coding Services" });
  await expect(coding).toContainText("Income");
  await expect(coding).not.toContainText("Opens");
  await expect(coding.locator("xpath=..")).toHaveAttribute("title", `Opens ${shortDate(opened)}`);
  await expect(list.getByRole("option", { name: "Coding Services" })).toBeDisabled();
  await expect(list.getByRole("option", { name: "Office" })).toBeEnabled();
  await page.keyboard.press("Escape");
  await expect(field).toHaveValue("");

  await rows.nth(1).getByRole("button", { name: /^Post / }).click();
  await expect(page.getByText(`Coding Services opens on ${shortDate(opened)}, after this transaction (${shortDate(waiting[1].date)}).`)).toBeVisible();
  await expect(inbox.getByRole("tab", { name: `Pending (${count})` })).toBeVisible();
});

test("an account that opens after a row's date is opened earlier from a dialog: the bank side on Post, a category on choosing it", async ({ page }) => {
  const company = companyFor("inbox-open-earlier");
  const bank = await connectSandboxBank(company);
  // The bank account imports to an account opened today, its transactions from long before.
  const opened = todayIso();
  await askBank(company.writer, `mutation { openAccount(name: "Assets:Bank:Late-Checking", date: "${opened}", currencies: ["USD"]) }`);
  await askBank(company.writer, `mutation { openAccount(name: "Income:Coding-Services", date: "${opened}", currencies: ["USD"]) }`);
  const checking = bank.accounts.find((account) => account.name === "Plaid Checking");
  await askBank(company.admin, "mutation($item: String!, $account: String!) { mapBankAccount(itemId: $item, accountId: $account, ledgerAccount: \"Assets:Bank:Late-Checking\", importFrom: \"2000-01-01\") { itemId } }", {
    item: bank.itemId,
    account: checking?.accountId ?? ""
  });
  const count = await fillInbox(company, bank);
  const waiting = await waitingOnNode(company.writer);
  expect(waiting[0].date < opened).toBe(true);
  const inbox = await openInbox(page, company.writer);
  const rows = inbox.locator("tbody tr");
  await expect(rows).toHaveCount(count);

  // An open category, but the bank side opens after the row: Post asks first; Cancel posts nothing.
  await chooseCategory(page, rows.first().getByLabel(/^Category, /), "Office");
  await rows.first().getByRole("button", { name: /^Post / }).click();
  const dialog = page.getByRole("dialog", { name: "Open Late Checking earlier?" });
  await expect(dialog).toContainText(`Late Checking opens on ${shortDate(opened)}, after this transaction (${shortDate(waiting[0].date)}).`);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(inbox.getByRole("tab", { name: `Pending (${count})` })).toBeVisible();
  await rows.first().getByRole("button", { name: /^Post / }).click();
  await page.getByRole("dialog", { name: "Open Late Checking earlier?" }).getByRole("button", { name: `Open from ${shortDate(waiting[0].date)}` }).click();
  await expect(page.getByText("Transaction posted")).toBeVisible();
  expect(await openedOn(company.writer, "Assets:Bank:Late-Checking")).toBe(waiting[0].date);

  // A category that opens after the row can be chosen, still saying when it opens; choosing it asks first.
  const field = rows.first().getByLabel(/^Category, /);
  await field.click();
  // Chosen like any other, its type on the right; the dialog says when it opens.
  await expect(page.getByRole("listbox").getByRole("option", { name: "Coding Services" })).toContainText("Income");
  await expect(page.getByRole("listbox").getByRole("option", { name: "Coding Services" })).not.toContainText("Opens");
  await page.getByRole("listbox").getByRole("option", { name: "Coding Services" }).click();
  const category = page.getByRole("dialog", { name: "Open Coding Services earlier?" });
  await expect(category).toContainText(`Coding Services opens on ${shortDate(opened)}, after this transaction (${shortDate(waiting[1].date)}).`);
  await category.getByRole("button", { name: `Open from ${shortDate(waiting[1].date)}` }).click();
  await expect(field).toHaveValue("Coding Services");
  await expect.poll(() => openedOn(company.writer, "Income:Coding-Services")).toBe(waiting[1].date);
  await rows.first().getByRole("button", { name: /^Post / }).click();
  await expect(inbox.getByRole("tab", { name: `Pending (${count - 2})` })).toBeVisible();
});

test("a row's + Add new opens New account with the name typed, as Expenses for money out and Income for money in; it becomes the row's category", async ({ page }) => {
  const { company, count } = await filledCompany("inbox-add-new");
  const inbox = await openInbox(page, company.writer);
  const rows = inbox.locator("tbody tr");
  await expect(rows).toHaveCount(count);
  // Columns: the checkbox, Date, Bank description, Spent, Received…
  const spentRow = rows.filter({ has: page.locator("td:nth-child(4)", { hasText: /\$/ }) }).first();
  const field = spentRow.getByLabel(/^Category, /);
  await field.click();
  await field.fill("Coffee Runs");
  await page.getByRole("listbox").getByRole("button", { name: '+ Add new "Coffee Runs"' }).click();
  const panel = page.getByRole("dialog", { name: "New account" });
  await expect(panel.getByLabel("Account name*")).toHaveValue("Coffee Runs");
  await expect(panel.getByLabel("Account type*", { exact: true })).toHaveValue("Expenses");
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Coffee Runs created")).toBeVisible();
  await expect(panel).toHaveCount(0);
  await expect(field).toHaveValue("Coffee Runs");
  await spentRow.getByRole("button", { name: /^Post / }).click();
  await expect(page.getByText("Transaction posted")).toBeVisible();
  await expect(inbox.getByRole("tab", { name: `Pending (${count - 1})` })).toBeVisible();

  // Money in starts on Income.
  const receivedRow = rows.filter({ has: page.locator("td:nth-child(5)", { hasText: /\$/ }) }).first();
  await receivedRow.getByLabel(/^Category, /).click();
  await page.getByRole("listbox").getByRole("button", { name: "+ Add new" }).click();
  await expect(panel.getByLabel("Account type*", { exact: true })).toHaveValue("Income");
  await expect(panel.getByLabel("Account name*")).toHaveValue("");
});

test("a row can be booked to any account but the bank's own: a new Equity account opens from the oldest waiting row, and a late one asks to open earlier", async ({ page }) => {
  const { company, count } = await filledCompany("inbox-any-account");
  const late = todayIso();
  await askBank(company.writer, `mutation { openAccount(name: "Equity:Owner-Draws", date: "${late}", currencies: ["USD"]) }`);
  // A card opened with the type the app records: the list names the type, not the root.
  await askBank(company.writer, 'mutation { openAccount(name: "Liabilities:Card:Amex", date: "2020-01-01", currencies: ["USD"], metadata: [{ key: "ui-type", value: "credit-card" }]) }');
  const waiting = await waitingOnNode(company.writer);
  const inbox = await openInbox(page, company.writer);
  const rows = inbox.locator("tbody tr");
  await expect(rows).toHaveCount(count);

  // The list: balance sheet accounts too, but not the account the bank account imports to.
  const field = rows.first().getByLabel(/^Category, /);
  await field.click();
  const list = page.getByRole("listbox");
  await expect(list.getByRole("option", { name: /^Bank › Savings/ })).toBeVisible();
  await expect(list.getByRole("option", { name: /^Card › Visa/ })).toBeVisible();
  await expect(list.getByRole("option", { name: /^Bank › Checking/ })).toHaveCount(0);

  // + Add new as Equity: As of starts on the oldest waiting row, so the account takes it.
  await field.fill("Shareholder contribution");
  await list.getByRole("button", { name: '+ Add new "Shareholder contribution"' }).click();
  const panel = page.getByRole("dialog", { name: "New account" });
  const type = panel.getByLabel("Account type*", { exact: true });
  await type.click();
  await type.fill("Equity");
  await panel.getByRole("option", { name: "Equity", exact: true }).click();
  await expect(panel.getByLabel("As of")).toHaveValue(waiting[0].date);
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Shareholder contribution created")).toBeVisible();
  await expect(field).toHaveValue("Shareholder contribution");
  await rows.first().getByRole("button", { name: /^Post / }).click();
  await expect(page.getByText("Transaction posted")).toBeVisible();

  // An Equity account opened today: choosing it on an older row asks to open it earlier, then it posts.
  const next = rows.first().getByLabel(/^Category, /);
  await next.click();
  // The account made in the panel shows the type it was given there; Visa, opened without one, its root.
  await expect(page.getByRole("listbox").getByRole("option", { name: /^Shareholder contribution/ })).toContainText("Equity");
  await expect(page.getByRole("listbox").getByRole("option", { name: /^Card › Visa/ })).toContainText("Liabilities");
  await expect(page.getByRole("listbox").getByRole("option", { name: /^Card › Amex/ })).toContainText("Credit Card");
  await next.fill("Owner");
  await page.getByRole("listbox").getByRole("option", { name: /^Owner Draws/ }).click();
  const dialog = page.getByRole("dialog", { name: "Open Owner Draws earlier?" });
  await expect(dialog).toContainText(`Owner Draws opens on ${shortDate(late)}, after this transaction (${shortDate(waiting[1].date)}).`);
  await dialog.getByRole("button", { name: /^Open from / }).click();
  await expect(next).toHaveValue("Owner Draws");
  await rows.first().getByRole("button", { name: /^Post / }).click();
  await expect(inbox.getByRole("tab", { name: `Pending (${count - 2})` })).toBeVisible();
});

test("a row's category is cleared by erasing it, and stays clear when the field is left and on reload", async ({ page }) => {
  const { company, count } = await filledCompany("inbox-clear");
  const inbox = await openInbox(page, company.writer);
  const rows = inbox.locator("tbody tr");
  await expect(rows).toHaveCount(count);
  const field = rows.first().getByLabel(/^Category, /);
  await chooseCategory(page, field, "Office");
  await expect(field).toHaveValue("Office");
  await expect(inbox.getByLabel("Filter transactions")).toContainText("Categorized (1)");

  await field.click();
  await field.press("ControlOrMeta+a");
  await field.press("Delete");
  await field.press("Tab");
  await expect(field).toHaveValue("");
  await expect(inbox.getByLabel("Filter transactions")).toContainText("Categorized (0)");
  // The choice is kept for the session: cleared, it stays cleared.
  await page.reload();
  await expect(rows.first().getByLabel(/^Category, /)).toHaveValue("");
  await rows.first().getByRole("button", { name: /^Post / }).click();
  await expect(page.getByText("Select a category first")).toBeVisible();
});

test("the cards and the selector list the accounts by how many wait, most first; the first is selected", async ({ page }) => {
  const company = companyFor("inbox-order");
  const bank = await connectSandboxBank(company);
  const mapped = [
    { name: "Plaid Checking", ledger: "Assets:Bank:Checking", title: "Assets › Bank › Checking" },
    { name: "Plaid Saving", ledger: "Assets:Bank:Savings", title: "Assets › Bank › Savings" },
    { name: "Plaid Credit Card", ledger: "Liabilities:Card:Visa", title: "Liabilities › Card › Visa" }
  ];
  for (const account of mapped) await mapSandboxAccount(company, bank, account.name, account.ledger);
  await fillInbox(company, bank);
  const counts = ((await askBank(company.writer, "{ bankInbox(first: 1) { waitingByAccount { accountId waiting } } }")).bankInbox as { waitingByAccount: { accountId: string; waiting: number }[] }).waitingByAccount;
  const waiting = (name: string) => counts.find((count) => count.accountId === bank.accounts.find((account) => account.name === name)?.accountId)?.waiting ?? 0;
  // Ties keep the bank's order, by account name (the three names sort as listed above).
  const expected = [...mapped].sort((first, second) => waiting(second.name) - waiting(first.name)).map((account) => account.title);

  const inbox = await openInbox(page, company.writer);
  await expect(page.locator("li[aria-label]")).toHaveCount(3);
  expect(await page.locator("li[aria-label]").evaluateAll((items) => items.map((item) => item.getAttribute("aria-label")))).toEqual(expected);
  const top = mapped.find((account) => account.title === expected[0]);
  await expect(inbox.getByRole("tab", { name: `Pending (${waiting(top?.name ?? "")})` })).toBeVisible();
});

test("Exclude, then Excluded lists it; Undo puts it back in Pending, on its row or for the selection", async ({ page }) => {
  const { company, count } = await filledCompany("inbox-excluded");
  const inbox = await openInbox(page, company.writer);
  const rows = inbox.locator("tbody tr");
  await expect(rows).toHaveCount(count);

  await rows.first().getByRole("button", { name: /^More actions, / }).click();
  await page.getByRole("menuitem", { name: "Exclude" }).click();
  await expect(page.getByText("Transaction excluded")).toBeVisible();
  const bar = page.getByRole("region", { name: "Selected transactions" });
  for (const index of [0, 1]) await rows.nth(index).getByRole("checkbox").check();
  await bar.getByRole("button", { name: "Exclude" }).click();
  await expect(page.getByText("2 transactions excluded")).toBeVisible();
  await expect(inbox.getByRole("tab", { name: `Pending (${count - 3})` })).toBeVisible();

  // QuickBooks' columns; the search only, no date or category filter.
  await inbox.getByRole("tab", { name: "Excluded" }).click();
  await expect(rows).toHaveCount(3);
  await expect(inbox.getByRole("columnheader")).toHaveText(["", "Date", "Bank description", "Amount", "Action"]);
  await expect(inbox.getByLabel("Filter by date")).toHaveCount(0);

  await rows.first().getByRole("button", { name: /^Undo / }).click();
  await expect(page.getByText("1 transaction moved back to Pending")).toBeVisible();
  await expect(rows).toHaveCount(2);
  await expect(inbox.getByRole("tab", { name: `Pending (${count - 2})` })).toBeVisible();

  await inbox.getByRole("checkbox", { name: "Select all on this page" }).check();
  await expect(bar).toContainText(/^2 (money out |money in )?transactions/);
  await bar.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("2 transactions moved back to Pending")).toBeVisible();
  await expect(inbox.getByText("No excluded transactions.")).toBeVisible();
  await expect(inbox.getByRole("tab", { name: `Pending (${count})` })).toBeVisible();
  expect(((await askBank(company.writer, "{ ignoredBankTransactions { total } }")).ignoredBankTransactions as { total: number }).total).toBe(0);
});

test("the detail form sends its memo as the narration; search and the category filter narrow the rows", async ({ page }) => {
  const { company, count } = await filledCompany("inbox-bulk");
  const inbox = await openInbox(page, company.writer);
  const rows = inbox.locator("tbody tr");
  await expect(rows).toHaveCount(count);

  await rows.first().getByRole("button", { expanded: false }).first().click();
  const details = inbox.getByRole("group", { name: /^Details, / });
  await chooseCategory(page, details.getByLabel("Category", { exact: true }), "Meals");
  await details.getByLabel("Memo").fill("Team lunch");
  await inbox.getByLabel("Filter transactions").selectOption("categorized");
  await expect(inbox.locator("tbody tr").filter({ has: page.getByRole("checkbox") })).toHaveCount(1);
  await details.getByRole("button", { name: "Post" }).click();
  await expect(page.getByText("Transaction posted")).toBeVisible();
  expect((await bookedEntries(company.writer))[0].narration).toBe("Team lunch");

  await inbox.getByLabel("Filter transactions").selectOption("all");
  await inbox.getByLabel("Search by description or payee").fill("zzz no such payee");
  await expect(inbox.getByText("No pending transactions.")).toBeVisible();
  await inbox.getByLabel("Search by description or payee").fill("");

  // Two chosen, one not: the selection bar posts the two and says one still needs a category.
  const remaining = inbox.locator("tbody tr").filter({ has: page.getByRole("checkbox") });
  for (const index of [0, 1]) await chooseCategory(page, remaining.nth(index).getByLabel(/^Category, /), "Office");
  for (const index of [0, 1, 2]) await remaining.nth(index).getByRole("checkbox").check();
  const bar = page.getByRole("region", { name: "Selected transactions" });
  await expect(bar).toContainText(/^3 (money out |money in )?transactions/);
  await bar.getByRole("button", { name: "Post" }).click();
  await expect(page.getByText("2 transactions posted")).toBeVisible();
  await expect(page.getByText("1 still need a category.")).toBeVisible();

  // What's left selected, excluded together.
  await remaining.nth(1).getByRole("checkbox").check();
  await bar.getByRole("button", { name: "Exclude" }).click();
  await expect(page.getByText("2 transactions excluded")).toBeVisible();
  expect(await waitingOnNode(company.writer)).toHaveLength(count - 5);
});

test("Update brings in what the bank has newly; then it's up to date", async ({ page }) => {
  const company = companyFor("inbox-update");
  const bank = await connectSandboxBank(company);
  await mapSandboxAccount(company, bank, "Plaid Checking", "Assets:Bank:Checking");
  await fillInbox(company, bank);
  // Saving's transactions were skipped while it wasn't mapped; mapped now, Update brings them.
  await mapSandboxAccount(company, bank, "Plaid Saving", "Assets:Bank:Savings");
  await openInbox(page, company.admin);
  await page.getByRole("button", { name: "Update", exact: true }).click();
  await expect(page.getByText(/^\d+ new transactions?$/)).toBeVisible();
  await page.getByRole("listitem", { name: "Assets › Bank › Savings" }).getByRole("button", { name: /^Savings/ }).click();
  await expect(page.getByRole("tab", { name: /^Pending \([1-9]\d*\)$/ })).toBeVisible();
  // Plaid's sandbox gives a new bank's history in waves, so a later Update may still bring some; it comes to nothing new.
  await expect
    .poll(
      async () => {
        await page.getByRole("button", { name: "Update", exact: true }).click();
        const upToDate = page.getByText("You're up to date");
        await page.getByText(/^You're up to date$|^\d+ new transactions?$/).last().waitFor();
        return upToDate.isVisible();
      },
      { timeout: 60_000, intervals: [3_000] }
    )
    .toBe(true);
});

test("Save that maps an account brings its transactions in, without Update", async ({ page }) => {
  const company = companyFor("inbox-after-save");
  const bank = await connectSandboxBank(company);
  // Once a fetch brings Checking's, Plaid's sandbox has the bank's history; Saving's were skipped while it wasn't mapped.
  await mapSandboxAccount(company, bank, "Plaid Checking", "Assets:Bank:Checking");
  await fillInbox(company, bank);
  await openInbox(page, company.admin);
  const fetches: string[] = [];
  page.on("request", (request) => {
    if (request.postData()?.includes("fetchBankTransactions")) fetches.push(request.url());
  });

  await page.getByRole("button", { name: "Edit Checking" }).click();
  const panel = page.getByRole("dialog", { name: `${SANDBOX_INSTITUTION_NAME} accounts` });
  const field = panel.getByLabel("Import to, Plaid Saving ••1111");
  await field.click();
  await field.fill("Savings");
  await page.getByRole("listbox").getByRole("option", { name: "Assets › Bank › Savings" }).click();
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(panel).toHaveCount(0);

  // No Update pressed: the page fetched the bank once, and Savings' transactions wait in its inbox.
  await expect(page.getByText(new RegExp(`^\\d+ new transactions? from ${SANDBOX_INSTITUTION_NAME}$`))).toBeVisible({ timeout: 30_000 });
  expect(fetches).toHaveLength(1);
  await page.getByRole("listitem", { name: "Assets › Bank › Savings" }).getByRole("button", { name: /^Savings/ }).click();
  await expect(page.getByRole("tab", { name: /^Pending \([1-9]\d*\)$/ })).toBeVisible();
});

test("a write key posts but has no Update; a read key sees the cards and what was posted, not what waits", async ({ page }) => {
  const { company } = await filledCompany("inbox-roles");
  const writerInbox = await openInbox(page, company.writer);
  await expect(writerInbox.getByRole("button", { name: /^Post/ }).first()).toBeVisible();
  await expect(writerInbox.getByRole("tab", { name: "Excluded" })).toBeVisible();
  // `me` leaves out what an admin alone may run: Update, Link account and its menu, the cards' pencil.
  await expect(page.getByRole("button", { name: "Update", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Link account" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Edit / })).toHaveCount(0);

  // One booked, for the read key to see.
  const { transactionId } = ((await askBank(company.writer, "{ bankInbox(first: 1) { transactions { transactionId } } }")).bankInbox as { transactions: { transactionId: string }[] }).transactions[0];
  await askBank(company.writer, 'mutation($id: String!) { classifyBankTransactions(items: [{ transactionId: $id, account: "Expenses:Office" }]) { ok } }', { id: transactionId });

  const reader = await page.context().newPage();
  const inbox = await openInbox(reader, company.reader);
  await expect(reader.getByRole("listitem", { name: "Assets › Bank › Checking" })).toBeVisible();
  // What waits and what was excluded are a write key's to see (`me`): *Posted* is the one tab, open.
  await expect(inbox.getByRole("tab")).toHaveText(["Posted"]);
  await expect(inbox.getByRole("tab", { name: "Posted" })).toHaveAttribute("aria-selected", "true");
  await expect(inbox.getByRole("table").getByText("Office").first()).toBeVisible();
  await expect(inbox.getByRole("alert")).toHaveCount(0);
  // An address kept from a key that could: *Posted* too.
  await reader.goto("/app/banking?tab=pending");
  await expect(inbox.getByRole("tab", { name: "Posted" })).toHaveAttribute("aria-selected", "true");
});
