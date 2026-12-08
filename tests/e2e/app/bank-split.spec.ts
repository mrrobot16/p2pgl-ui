import { expect, test, type Locator, type Page } from "@playwright/test";

import { askBank, bankCompany, connectSandboxBank, fillInbox, type BankCompanyName, type BankTestCompany } from "@tests/e2e/bank-companies";
import { seedCompanies, type TestCompany } from "@tests/e2e/companies";

// Splitting a bank transaction (docs/parity/bank-transactions.md, *Split*;
// gl-node 0.9.0) against Plaid's sandbox, each test with a company of its
// own, as bank-inbox.spec.ts.

type Waiting = { transactionId: string; date: string; payee: string | null; description: string | null; amount: { number: string } };
type Booked = { txid: string; narration: string | null; postings: { account: string; amount: { number: string }; metadata: { key: string; value: string }[] }[] };

/** The company with Plaid Checking imported to `ledgerAccount`, and its waiting transactions, as the inbox lists them. */
async function filledInbox(name: BankCompanyName, ledgerAccount: string, prepare: (company: BankTestCompany) => Promise<void> = async () => {}): Promise<{ company: BankTestCompany; waiting: Waiting[] }> {
  const found = bankCompany(name);
  test.skip(found === null, "Plaid's sandbox credentials aren't in .env (E2E_PLAID_CLIENT_ID, E2E_PLAID_SECRET)");
  const company = found as BankTestCompany;
  await prepare(company);
  const bank = await connectSandboxBank(company);
  await askBank(company.admin, 'mutation($item: String!, $account: String!, $ledger: String!) { mapBankAccount(itemId: $item, accountId: $account, ledgerAccount: $ledger, importFrom: "2000-01-01") { itemId } }', {
    item: bank.itemId,
    account: bank.accounts.find((account) => account.name === "Plaid Checking")?.accountId ?? "",
    ledger: ledgerAccount
  });
  await fillInbox(company, bank);
  const { bankInbox } = (await askBank(company.writer, "{ bankInbox(first: 1000) { transactions { transactionId date payee description amount { number } } } }")) as { bankInbox: { transactions: Waiting[] } };
  return { company, waiting: bankInbox.transactions };
}

async function openInbox(page: Page, company: TestCompany): Promise<Locator> {
  await seedCompanies(page, [company]);
  await page.goto("/app/banking");
  const inbox = page.getByRole("region", { name: "Bank inbox" });
  await expect(inbox).toBeVisible();
  return inbox;
}

async function openSplit(page: Page, row: Locator): Promise<Locator> {
  await row.getByRole("button", { name: /^More actions, / }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["Split", "Exclude"]);
  await page.getByRole("menuitem", { name: "Split" }).click();
  const window = page.getByRole("dialog", { name: "Split transaction" });
  await expect(window).toBeVisible();
  return window;
}

async function chooseCategory(scope: Locator, line: number, account: string): Promise<void> {
  const field = scope.getByLabel(`Category, line ${line}`);
  await field.click();
  await field.fill(account);
  await scope.getByRole("listbox").getByRole("option", { name: new RegExp(`^${account}`) }).first().click();
  await expect(field).toHaveValue(account);
}

async function booked(company: TestCompany, ledgerAccount: string): Promise<Booked[]> {
  return (await askBank(company, "query($account: String!) { journal(account: $account, limit: 1000) { txid narration postings { account amount { number } metadata { key value } } } }", { account: ledgerAccount })).journal as Booked[];
}

function cents(number: string): number {
  return Math.round(Number(number) * 100);
}

function shortDate(date: string): string {
  return `${date.slice(5, 7)}/${date.slice(8, 10)}/${date.slice(0, 4)}`;
}

function todayIso(): string {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
}

test("Split divides a transaction over several categories: what's left fills in, a minus goes the other way, descriptions are kept", async ({ page }) => {
  const { company, waiting } = await filledInbox("inbox-split", "Assets:Bank:Checking");
  const inbox = await openInbox(page, company.writer);
  const rows = inbox.locator("tbody tr");
  await expect(rows).toHaveCount(waiting.length);
  const [first] = waiting;
  const total = Math.abs(cents(first.amount.number));

  // The row's category starts the first line; the memo starts as the bank description.
  const rowField = rows.first().getByLabel(/^Category, /);
  await rowField.click();
  await page.getByRole("option", { name: /^Office/ }).click();
  const window = await openSplit(page, rows.first());
  await expect(window.getByLabel("Category, line 1")).toHaveValue("Office");
  await expect(window.getByLabel("Memo")).toHaveValue(first.description ?? first.payee ?? "");
  await expect(window).toContainText(cents(first.amount.number) < 0 ? "Spent" : "Received");
  await expect(window.getByRole("button", { name: "Remove line 1" })).toBeDisabled();
  const post = window.getByRole("button", { name: "Split and post" });
  await expect(post).toBeDisabled();

  // Nothing typed: Escape closes it at once, and focus goes back to the row.
  await page.keyboard.press("Escape");
  await expect(window).toHaveCount(0);
  await expect(rows.first().getByRole("button", { name: /^More actions, / })).toBeFocused();

  // Typed lines: Escape closes an open list first, then asks; Escape on the question keeps editing.
  await openSplit(page, rows.first());
  await window.getByLabel("Amount, line 1").fill("1.00");
  await window.getByLabel("Amount, line 2").click();
  await page.keyboard.type("7");
  await expect(window.getByLabel("Amount, line 2")).toHaveValue("7");
  await window.getByLabel("Amount, line 2").fill("");
  await window.getByLabel("Amount, line 1").click();
  await window.getByLabel("Category, line 2").click();
  await expect(window.getByRole("listbox")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(window.getByRole("listbox")).toHaveCount(0);
  const question = page.getByRole("dialog", { name: "Discard this split?" });
  await expect(question).toHaveCount(0);
  // Leaving the first amount filled the last line with what's left.
  await expect(window.getByLabel("Amount, line 2")).toHaveValue(((total - 100) / 100).toFixed(2));
  await page.keyboard.press("Escape");
  await expect(question).toContainText("The lines you typed won't be kept.");
  await page.keyboard.press("Escape");
  await expect(question).toHaveCount(0);
  await expect(window.getByLabel("Amount, line 1")).toHaveValue("1.00");
  await window.getByRole("button", { name: "Cancel" }).click();
  await question.getByRole("button", { name: "Keep editing" }).click();
  await window.getByRole("button", { name: "Close" }).click();
  await question.getByRole("button", { name: "Discard" }).click();
  await expect(window).toHaveCount(0);
  // The page behind scrolls again.
  expect(await page.evaluate(() => document.body.style.overflow)).toBe("");

  // Reset goes back to the two lines it started with.
  await openSplit(page, rows.first());
  await window.getByLabel("Amount, line 1").fill("abc");
  await expect(window.getByLabel("Amount, line 1")).toHaveAttribute("aria-invalid", "true");
  await window.getByRole("button", { name: "Reset" }).click();
  await expect(window.getByLabel("Amount, line 1")).toHaveValue("");
  await expect(window.getByLabel("Category, line 1")).toHaveValue("Office");

  // More than the bank's amount on two lines, and a minus line for what's over: it starts there by itself.
  await window.getByLabel("Amount, line 1").fill((total / 100).toFixed(2));
  await window.getByLabel("Description, line 1").fill("Printer ink");
  // Straight into the last amount, with the mouse: typing replaces what was filled in.
  await window.getByLabel("Amount, line 2").click();
  await page.keyboard.type("2.5");
  await expect(window.getByLabel("Amount, line 2")).toHaveValue("2.5");
  await expect(window.getByText("-$2.50")).toBeVisible();
  await window.getByRole("button", { name: "Add lines" }).click();
  await expect(window.getByLabel("Amount, line 3")).toHaveValue("-2.50");
  await chooseCategory(window, 2, "Meals");
  await expect(post).toBeDisabled();

  // A new account from a line becomes its category.
  await window.getByLabel("Category, line 3").fill("Refunds");
  await window.getByRole("button", { name: '+ Add new "Refunds"' }).click();
  const panel = page.getByRole("dialog", { name: "New account" });
  await panel.getByRole("button", { name: "Save", exact: true }).click();
  await expect(panel).toHaveCount(0);
  await expect(window.getByLabel("Category, line 3")).toHaveValue(/Refunds$/);

  await window.getByLabel("Memo").fill("Office run");
  await post.click();
  await expect(page.getByText("Transaction posted")).toBeVisible();
  await expect(window).toHaveCount(0);
  await expect(inbox.getByRole("tab", { name: `Pending (${waiting.length - 1})` })).toBeVisible();

  // The entry: the bank's posting, then a line each the other way, the description on its own.
  const [entry] = await booked(company.writer, "Assets:Bank:Checking");
  const direction = cents(first.amount.number) < 0 ? 1 : -1;
  expect(entry.narration).toBe("Office run");
  expect(entry.postings.map((posting) => cents(posting.amount.number))).toEqual([cents(first.amount.number), direction * total, direction * 250, direction * -250]);
  expect(entry.postings.slice(0, 3).map((posting) => posting.account)).toEqual(["Assets:Bank:Checking", "Expenses:Office", "Expenses:Meals"]);
  expect(entry.postings[3].account).toContain("Refunds");
  expect(entry.postings[1].metadata).toContainEqual({ key: "ui-memo", value: "Printer ink" });
  expect(entry.postings[2].metadata.some(({ key }) => key === "ui-memo")).toBe(false);

  await inbox.getByRole("tab", { name: "Posted" }).click();
  await expect(inbox.locator("tbody tr").first()).toContainText("Split");
  await page.goto(`/app/transactions?txid=${entry.txid}`);
  await expect(page.getByRole("dialog", { name: "Transaction" }).getByRole("row", { name: /Office/ })).toContainText("Printer ink");
});

test("accounts that open after a split transaction are opened earlier from one dialog, gl-node's own list too", async ({ page }) => {
  const opened = todayIso();
  const { company, waiting } = await filledInbox("inbox-split-late", "Assets:Bank:Late-Checking", async ({ writer }) => {
    for (const name of ["Assets:Bank:Late-Checking", "Expenses:Coding", "Expenses:Supplies"]) await askBank(writer, `mutation { openAccount(name: "${name}", date: "${opened}", currencies: ["USD"]) }`);
  });
  // The screen believes Supplies opened long ago, so only gl-node can say it didn't.
  await page.route(`${company.writer.nodeUrl}/**`, async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    const response = await route.fetch();
    const body = (await response.text()).replace(/\{[^{}]*"name":"Expenses:Supplies"[^{}]*/g, (account) => account.replace(/"openedOn":"[^"]*"/, '"openedOn":"2000-01-01"'));
    await route.fulfill({ response, body });
  });
  const inbox = await openInbox(page, company.writer);
  const rows = inbox.locator("tbody tr");
  await expect(rows).toHaveCount(waiting.length);
  const oldest = shortDate(waiting[0].date);

  const window = await openSplit(page, rows.first());
  await chooseCategory(window, 1, "Coding");
  await window.getByLabel("Amount, line 1").fill("1");
  await chooseCategory(window, 2, "Office");
  await window.getByRole("button", { name: "Split and post" }).click();
  const dialog = page.getByRole("dialog", { name: "Open these accounts earlier?" });
  await expect(dialog).toContainText(`Coding opens on ${shortDate(opened)}, after this transaction (${oldest}). Late-Checking opens on ${shortDate(opened)}, after it too.`);
  // Cancel posts nothing and keeps the lines.
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(window.getByLabel("Amount, line 1")).toHaveValue("1");
  await window.getByRole("button", { name: "Split and post" }).click();
  await dialog.getByRole("button", { name: `Open from ${oldest}` }).click();
  await expect(page.getByText("Transaction posted")).toBeVisible();
  await expect(window).toHaveCount(0);
  await expect(inbox.getByRole("tab", { name: `Pending (${waiting.length - 1})` })).toBeVisible();

  // From the row's detail form; gl-node's list asks the same way.
  await rows.first().locator("button[aria-expanded]").first().click();
  await inbox.getByRole("group", { name: /^Details, / }).getByRole("button", { name: "Split" }).click();
  await chooseCategory(window, 1, "Supplies");
  await window.getByLabel("Amount, line 1").fill("1");
  await chooseCategory(window, 2, "Office");
  await window.getByRole("button", { name: "Split and post" }).click();
  const supplies = page.getByRole("dialog", { name: "Open Supplies earlier?" });
  await expect(supplies).toContainText(`Supplies opens on ${shortDate(opened)}, after this transaction (${shortDate(waiting[1].date)}).`);
  await supplies.getByRole("button", { name: /^Open from / }).click();
  await expect(window).toHaveCount(0);
  await expect.poll(async () => (await booked(company.writer, "Expenses:Supplies")).length).toBe(1);
});
