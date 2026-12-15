import { expect, type Locator, type Page } from "@playwright/test";

import { askBank, bankCompany, bankSays, connectSandboxBank, fillInbox, mapSandboxAccount, type BankTestCompany, type InboxTransaction, type SandboxBank } from "@tests/e2e/bank-companies";
import { createCompanyOnNode, grantKey, seedCompanies, test, type TestCompany } from "@tests/e2e/companies";
import { runningGlNode } from "@tests/e2e/settings";

// Editing part 4 on gl-node 0.10.0 (docs/parity/editing.md): several
// deleted at once from the Transactions list and the register, the deleted
// list, and *Undo* on Bank Transactions' *Posted*. Entries written by Ana
// through the API, deleted by Ben in the app; the tests run in order.

test.describe.configure({ mode: "default" });

type Line = [string, string];
let books: { ana: TestCompany; ben: TestCompany; reader: TestCompany };

const ALL_DATES = "/app/transactions?reportPeriod=all_dates";
const CHECKING_REGISTER = "/app/register?account=Assets%3ABank%3AChecking";
const TIME = /^\d{2}\/\d{2}\/\d{4}, \d{1,2}:\d{2} [AP]M$/;

async function write(company: TestCompany, date: string, payee: string, lines: Line[]): Promise<string> {
  const postings = lines.map(([account, number]) => ({ account, amount: { number, currency: "USD" } }));
  const data = await askBank(company, "mutation($input: TransactionInput!) { appendTransaction(input: $input) { txid } }", { input: { date, payee, narration: `${payee}'s memo`, metadata: [{ key: "ui-type", value: "journal" }], postings } });
  return (data.appendTransaction as { txid: string }).txid;
}

const office = (amount: string): Line[] => [
  ["Assets:Bank:Checking", `-${amount}`],
  ["Expenses:Office", amount]
];

async function payees(company: TestCompany): Promise<string[]> {
  return ((await askBank(company, "{ journal(limit: 1000) { payee } }")).journal as { payee: string }[]).map((entry) => entry.payee).sort();
}

test.beforeAll(async () => {
  const ana = await createCompanyOnNode({ role: "WRITE", personName: "Ana Writer" });
  for (const name of ["Assets:Bank:Checking", "Expenses:Office", "Equity:Owner"]) await askBank(ana, 'mutation($name: String!) { openAccount(name: $name, date: "2026-01-01", currencies: ["USD"]) }', { name });
  await write(ana, "2026-01-02", "Owner", [
    ["Assets:Bank:Checking", "1000.00"],
    ["Equity:Owner", "-1000.00"]
  ]);
  books = { ana, ben: await grantKey(ana, "WRITE", "Ben Bookkeeper"), reader: await grantKey(ana, "READ", "Rae Reader") };
});

async function open(page: Page, company: TestCompany, address: string): Promise<Locator> {
  await seedCompanies(page, [company]);
  await page.goto(address);
  const table = page.getByRole("table").first();
  await expect(table.getByRole("button", { name: /: open this transaction$/ }).first()).toBeVisible();
  return table;
}

const bar = (page: Page) => page.getByRole("region", { name: "Selected transactions" });
const tick = (table: Locator, name: string) => table.getByRole("checkbox", { name: `Select ${name}`, exact: true });
const answer = (page: Page, title: string) => page.getByRole("dialog", { name: title }).getByRole("button", { name: "Delete", exact: true }).click();

test("the Transactions list: tick some, Delete asks once and deletes them all; another page or search starts with none ticked", async ({ page }) => {
  await write(books.ana, "2026-02-01", "Paper", office("10.00"));
  await write(books.ana, "2026-02-02", "Pens", office("20.00"));
  await write(books.ana, "2026-02-03", "Ink", office("30.00"));
  const table = await open(page, books.ben, ALL_DATES);
  await tick(table, "02/01/2026 Paper").check();
  // A click in the checkbox's cell, beside it, opens nothing; ticking doesn't either.
  await tick(table, "02/02/2026 Pens").locator("..").dispatchEvent("click");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(bar(page)).toContainText("1 transaction");

  const filter = page.getByLabel("Filter by number, payee, description or account");
  await filter.fill("pens's");
  await expect(table.locator("tbody tr")).toHaveCount(1);
  await expect(bar(page)).toHaveCount(0);
  await filter.fill("");
  await expect(tick(table, "02/01/2026 Paper")).not.toBeChecked();

  await tick(table, "02/01/2026 Paper").check();
  await tick(table, "02/02/2026 Pens").check();
  await expect(bar(page)).toContainText("2 transactions");
  await bar(page).getByRole("button", { name: "Delete" }).click();
  const question = page.getByRole("dialog", { name: "Delete 2 transactions?" });
  await expect(question.getByText("They leave your books and reports. Their history is kept.")).toBeVisible();
  // None from the bank: no choice.
  await expect(question.getByRole("radio")).toHaveCount(0);
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(bar(page)).toContainText("2 transactions");
  await bar(page).getByRole("button", { name: "Delete" }).click();
  await answer(page, "Delete 2 transactions?");
  await expect(page.getByText("2 transactions deleted", { exact: true })).toBeVisible();
  await expect(bar(page)).toHaveCount(0);
  await expect(tick(table, "02/01/2026 Paper")).toHaveCount(0);
  await expect(tick(table, "02/03/2026 Ink")).toBeVisible();
  expect(await payees(books.ana)).toEqual(["Ink", "Owner"]);
});

test("Deleted lists them, the latest first, with who and when; a row opens its window; dates and search are greyed, and come back as they were", async ({ page }) => {
  // One more, deleted after the two, by the node's operator.
  const last = await write(books.ana, "2026-01-15", "Stamps", office("5.00"));
  // gl-node dates a delete to the second, and lists the later second first.
  await page.waitForTimeout(1100);
  await askBank({ ...books.ana, key: runningGlNode().operatorKey }, "mutation($txid: TxId!) { deleteTransactions(items: [{ txid: $txid }]) { ok } }", { txid: last });

  // A read key sees it all, and ticks nothing.
  await open(page, books.reader, `${ALL_DATES}&search=ink`);
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().startsWith(runningGlNode().url) && request.method() === "POST") requests.push(request.postData() ?? "");
  });
  await page.getByRole("combobox", { name: "Show", exact: true }).selectOption("deleted");
  const table = page.getByRole("table");
  await expect(table.getByRole("columnheader", { name: "Deleted by" })).toBeVisible();
  await expect(table.getByRole("columnheader")).toHaveText(["Date", "No.", "Payee", "Description", "Accounts", "Amount", "Deleted by", "Deleted on"]);
  await expect(table.locator("tbody tr")).toHaveCount(3);
  expect(requests).toHaveLength(1);
  const first = table.locator("tbody tr").first().getByRole("cell");
  await expect(first.nth(0)).toHaveText("01/15/2026");
  await expect(first.nth(2)).toHaveText("Stamps");
  await expect(first.nth(5)).toHaveText("$5.00");
  await expect(first.nth(6)).toHaveText("Operator");
  await expect(first.nth(7)).toHaveText(TIME);
  await expect(table.locator("tbody tr").filter({ hasText: "Ben Bookkeeper" })).toHaveCount(2);
  const filter = page.getByLabel("Filter by number, payee, description or account");
  for (const field of [page.getByLabel("Dates"), page.getByLabel("From"), page.getByLabel("To", { exact: true }), filter]) await expect(field).toBeDisabled();

  await page.getByRole("button", { name: "01/15/2026: open this transaction" }).click();
  const window = page.getByRole("dialog", { name: "Transaction" });
  await expect(window.getByText(/^Deleted by Operator, /).first()).toBeVisible();
  await expect(window.getByRole("button", { name: "Delete", exact: true })).toHaveCount(0);
  await page.keyboard.press("Escape");

  // The choice is in the address, so it comes back; the dates and the search were kept beside it.
  await expect(page).toHaveURL(/show=deleted/);
  await page.reload();
  await expect(table.locator("tbody tr")).toHaveCount(3);
  await page.getByRole("combobox", { name: "Show", exact: true }).selectOption("all");
  await expect(filter).toHaveValue("ink");
  await expect(page.getByLabel("Dates")).toHaveValue("all_dates");
  await expect(table.locator("tbody tr")).toHaveCount(1);
});

test("a company with nothing deleted: No deleted transactions.", async ({ page }) => {
  const company = await createCompanyOnNode({ role: "READ" });
  await seedCompanies(page, [company]);
  await page.goto("/app/transactions?show=deleted");
  await expect(page.getByText("No deleted transactions.")).toBeVisible();
});

test("with some refused, a window says how many of each, and names each one and why", async ({ page }) => {
  await write(books.ana, "2026-03-01", "Kept", office("1.00"));
  const changed = await write(books.ana, "2026-03-02", "Changed", office("2.00"));
  const gone = await write(books.ana, "2026-03-03", "Gone", office("3.00"));
  const table = await open(page, books.ben, ALL_DATES);
  for (const name of ["03/01/2026 Kept", "03/02/2026 Changed", "03/03/2026 Gone"]) await tick(table, name).check();
  // Meanwhile Ana changes one and deletes another.
  await askBank(books.ana, "mutation($txid: TxId!, $input: TransactionInput!) { editTransaction(txid: $txid, input: $input) { txid } }", {
    txid: changed,
    input: { date: "2026-03-02", payee: "Changed", narration: "By Ana", metadata: [], postings: office("2.50").map(([account, number]) => ({ account, amount: { number, currency: "USD" } })) }
  });
  await askBank(books.ana, "mutation($txid: TxId!) { deleteTransactions(items: [{ txid: $txid }]) { ok } }", { txid: gone });
  await bar(page).getByRole("button", { name: "Delete" }).click();
  await answer(page, "Delete 3 transactions?");
  const window = page.getByRole("dialog", { name: "1 deleted, 2 not deleted" });
  await expect(window.getByRole("listitem")).toHaveText(["03/03/2026 GoneSomeone deleted this transaction.", "03/02/2026 ChangedSomeone changed this transaction."]);
  await window.getByRole("button", { name: "Close", exact: true }).last().click();
  // The list shows it as it is now, with nothing ticked: the one changed is another version.
  await expect(table.getByText("By Ana")).toBeVisible();
  await expect(tick(table, "03/03/2026 Gone")).toHaveCount(0);
  await expect(bar(page)).toHaveCount(0);
  expect(await payees(books.ana)).toEqual(["Changed", "Ink", "Owner"]);
});

test("the register: an entry with two lines in it is ticked and deleted once; one alone is asked as one; the balance follows", async ({ page }) => {
  await write(books.ana, "2026-04-01", "Two lines", [
    ["Assets:Bank:Checking", "-40.00"],
    ["Assets:Bank:Checking", "-2.00"],
    ["Expenses:Office", "42.00"]
  ]);
  await write(books.ana, "2026-04-02", "Alone", office("7.00"));
  const reader = await page.context().newPage();
  await open(reader, books.reader, CHECKING_REGISTER);
  await expect(reader.getByRole("checkbox")).toHaveCount(0);
  await reader.close();

  const table = await open(page, books.ben, CHECKING_REGISTER);
  const twoLines = tick(table, "04/01/2026 Two lines");
  await expect(twoLines).toHaveCount(2);
  await twoLines.first().check();
  await expect(twoLines.last()).toBeChecked();
  await expect(bar(page)).toContainText("1 transaction");
  await tick(table, "04/02/2026 Alone").check();
  await expect(bar(page)).toContainText("2 transactions");
  // Opened to edit, it isn't among those ticked: the row has a Delete of its own.
  await table.getByRole("button", { name: "04/02/2026: open this transaction" }).click();
  await expect(table.getByRole("button", { name: "Save", exact: true })).toBeVisible();
  await expect(bar(page)).toContainText("1 transaction");
  await table.getByRole("button", { name: "Cancel", exact: true }).click();
  await tick(table, "04/02/2026 Alone").uncheck();
  await bar(page).getByRole("button", { name: "Delete" }).click();
  await answer(page, "Delete this transaction?");
  await expect(page.getByText("Transaction deleted", { exact: true })).toBeVisible();
  await expect(twoLines).toHaveCount(0);
  // 1,000.00 less Ink's 30.00, Changed's 2.50 and Alone's 7.00.
  await expect(page.getByRole("group", { name: "Ending Balance" })).toContainText("$960.50");

  // All on the page, and the bar's close.
  const all = table.getByRole("checkbox", { name: "Select all on this page" });
  await all.check();
  await expect(bar(page)).toContainText("4 transactions");
  await bar(page).getByRole("button", { name: "Clear selection" }).click();
  await expect(all).not.toBeChecked();
  await expect(bar(page)).toHaveCount(0);
});

// From the bank, against Plaid's sandbox.

function bankBooks(): BankTestCompany {
  const company = bankCompany("entry-several");
  test.skip(company === null, "Plaid's sandbox credentials aren't in .env (E2E_PLAID_CLIENT_ID, E2E_PLAID_SECRET)");
  return company as BankTestCompany;
}

async function waiting(company: TestCompany): Promise<InboxTransaction[]> {
  return ((await askBank(company, "{ bankInbox(first: 1000) { transactions { transactionId itemId accountId date amount { number currency } payee description } } }")).bankInbox as { transactions: InboxTransaction[] }).transactions;
}

async function post(company: TestCompany, transactions: InboxTransaction[]): Promise<void> {
  const items = transactions.map(({ transactionId }) => ({ transactionId, account: "Expenses:Office" }));
  const data = await askBank(company, "mutation($items: [ClassifyInput!]!) { classifyBankTransactions(items: $items) { ok } }", { items });
  expect((data.classifyBankTransactions as { ok: boolean }[]).every((booking) => booking.ok)).toBe(true);
}

const POSTED = "/app/banking?account=Assets%3ABank%3AChecking&tab=posted";
let bank: SandboxBank | null = null;

test("Posted: Undo on a row, and for those ticked, moves them back to Pending with no question; one the bank withdrew says so", async ({ page }, testInfo) => {
  const company = bankBooks();
  testInfo.setTimeout(90_000);
  bank = await connectSandboxBank(company);
  await mapSandboxAccount(company, bank, "Plaid Checking", "Assets:Bank:Checking");
  await fillInbox(company, bank);
  const inbox = await waiting(company.writer);
  const count = inbox.length;
  expect(count).toBeGreaterThan(4);
  await post(company.writer, inbox.slice(0, 4));
  await bankSays(company.admin, [{ transaction: inbox[0], now: "withdrawn" }]);

  await seedCompanies(page, [company.reader]);
  await page.goto(POSTED);
  const posted = page.getByRole("region", { name: "Bank inbox" });
  const rows = posted.locator("tbody tr");
  await expect(rows).toHaveCount(4);
  await expect(posted.getByRole("checkbox")).toHaveCount(0);
  await expect(posted.getByRole("button", { name: /^Undo/ })).toHaveCount(0);

  const writer = await page.context().browser()!.newPage();
  await seedCompanies(writer, [company.writer]);
  await writer.goto(POSTED);
  const mine = writer.getByRole("region", { name: "Bank inbox" });
  const mineRows = mine.locator("tbody tr");
  await expect(mineRows).toHaveCount(4);
  await expect(mine.getByRole("columnheader")).toHaveText(["", "Date", "Bank description", "Spent", "Received", "From/To", "Match/Category", "Transaction Posted", "Action"]);

  // The withdrawn one leaves the books, and nothing goes back.
  await mineRows.filter({ hasText: "Removed by bank" }).getByRole("button", { name: /^Undo / }).click();
  await expect(writer.getByText("Transaction deleted. Your bank has removed it, so it isn't in Pending.")).toBeVisible();
  await expect(mineRows).toHaveCount(3);

  await mineRows.first().getByRole("button", { name: /^Undo / }).click();
  await expect(writer.getByText("Transaction moved back to Pending", { exact: true })).toBeVisible();
  await expect(mineRows).toHaveCount(2);
  await expect(mine.getByRole("tab", { name: `Pending (${count - 3})` })).toBeVisible();

  await mine.getByRole("checkbox", { name: "Select all on this page" }).check();
  await expect(bar(writer)).toContainText(/^2 (money out |money in )?transactions/);
  await bar(writer).getByRole("button", { name: "Undo" }).click();
  await expect(writer.getByText("2 transactions moved back to Pending", { exact: true })).toBeVisible();
  await expect(mine.getByText("No posted transactions.")).toBeVisible();
  await expect(mine.getByRole("tab", { name: `Pending (${count - 1})` })).toBeVisible();
  expect(await waiting(company.writer)).toHaveLength(count - 1);
  await writer.close();
});

test("the Transactions list with some from the bank asks where those go; with their bank not connected, only Exclude it works", async ({ page }) => {
  const company = bankBooks();
  test.skip(bank === null, "needs the bank the test before connected");
  const { itemId, accounts } = bank as SandboxBank;
  const inbox = await waiting(company.writer);
  const excluded = inbox.slice(0, 2);
  await post(company.writer, inbox.slice(0, 4));
  await write(company.writer, "2026-01-05", "By hand", office("9.00"));

  const table = await open(page, company.writer, ALL_DATES);
  const rows = table.locator("tbody tr");
  await expect(rows).toHaveCount(5);
  // Newest first: the two oldest posted, and the one written by hand, wherever it falls.
  const byHand = tick(table, "01/05/2026 By hand");
  await byHand.check();
  const fromBank = rows.filter({ hasNotText: "By hand" });
  for (const index of [2, 3]) await fromBank.nth(index).getByRole("checkbox").check();
  await bar(page).getByRole("button", { name: "Delete" }).click();
  const three = page.getByRole("dialog", { name: "Delete 3 transactions?" });
  await expect(three.getByRole("radio", { name: "Back to Pending" })).toBeChecked();
  await three.getByRole("radio", { name: "Exclude it" }).check();
  await three.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("3 transactions deleted", { exact: true })).toBeVisible();
  await expect(rows).toHaveCount(2);
  const ignored = async () => ((await askBank(company.writer, "{ ignoredBankTransactions(first: 1000) { transactions { transactionId } } }")).ignoredBankTransactions as { transactions: { transactionId: string }[] }).transactions.map((each) => each.transactionId);
  expect((await ignored()).sort()).toEqual(excluded.map((each) => each.transactionId).sort());

  // Its account no longer maps to the books: those can't go back to Pending.
  const checking = accounts.find((each) => each.name === "Plaid Checking");
  await askBank(company.admin, "mutation($item: String!, $account: String!) { unmapBankAccount(itemId: $item, accountId: $account) { itemId } }", { item: itemId, account: checking?.accountId });
  await write(company.writer, "2026-01-06", "By hand too", office("8.00"));
  await page.reload();
  await expect(rows).toHaveCount(3);
  await table.getByRole("checkbox", { name: "Select all on this page" }).check();
  await bar(page).getByRole("button", { name: "Delete" }).click();
  await answer(page, "Delete 3 transactions?");
  const window = page.getByRole("dialog", { name: "1 deleted, 2 not deleted" });
  await expect(window.getByText("This bank isn't connected, so it can't go back to Pending.")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(window).toHaveCount(0);
  // Those two stay ticked, and the next question offers what can work.
  await expect(bar(page)).toContainText("2 transactions");
  await bar(page).getByRole("button", { name: "Delete" }).click();
  const two = page.getByRole("dialog", { name: "Delete 2 transactions?" });
  await expect(two.getByRole("radio")).toHaveCount(1);
  await expect(two.getByRole("radio", { name: "Exclude it" })).toBeChecked();
  await two.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("2 transactions deleted", { exact: true })).toBeVisible();
  await expect(page.getByText("No transactions in this period.")).toBeVisible();
});
