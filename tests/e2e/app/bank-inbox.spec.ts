import { expect, test, type Locator, type Page } from "@playwright/test";

import { askBank, bankCompany, connectSandboxBank, fillInbox, mapSandboxAccount, type BankCompanyName, type BankTestCompany } from "@tests/e2e/bank-companies";
import { seedCompanies, type TestCompany } from "@tests/e2e/companies";

// The bank inbox (docs/parity/bank-transactions.md) against Plaid's sandbox:
// each test has a company of its own with Plaid on, connects the sandbox
// bank, maps Plaid Checking and fetches its transactions through gl-node,
// then works the inbox from the page.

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

  await inbox.getByRole("tab", { name: "Posted" }).click();
  await expect(inbox.locator("tbody tr")).toHaveCount(1);
  await expect(inbox.locator("tbody tr").first()).toContainText("Expenses › Office");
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

test("a write key posts but has no Update; a read key sees the cards but not the inbox", async ({ page }) => {
  const { company } = await filledCompany("inbox-roles");
  const writerInbox = await openInbox(page, company.writer);
  await expect(writerInbox.getByRole("button", { name: /^Post/ }).first()).toBeVisible();
  // `me` leaves out what an admin alone may run: Update, Link account and its menu, the cards' pencil.
  await expect(page.getByRole("button", { name: "Update", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Link account" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Edit / })).toHaveCount(0);

  const reader = await page.context().newPage();
  const inbox = await openInbox(reader, company.reader);
  await expect(reader.getByRole("listitem", { name: "Assets › Bank › Checking" })).toBeVisible();
  await expect(inbox.getByRole("alert")).toHaveText("Your key can't do this.");
});
