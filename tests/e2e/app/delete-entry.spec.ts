import { expect, type Locator, type Page } from "@playwright/test";

import { askBank, bankCompany, connectSandboxBank, fillInbox, mapSandboxAccount, type BankTestCompany, type SandboxBank } from "@tests/e2e/bank-companies";
import { createCompanyOnNode, grantKey, seedCompanies, test, type TestCompany } from "@tests/e2e/companies";
import { seededCompany } from "@tests/e2e/seeded-books";
import { runningGlNode } from "@tests/e2e/settings";

// Editing part 1 on gl-node 0.10.0 (docs/parity/editing.md): the
// transaction's window with its history and Delete. One company for the
// lot (the test node serves at most 100), entries written by Ana through
// the API, deleted by Ben from the app; the tests run in order.

test.describe.configure({ mode: "default" });

type Line = [string, string];
type Books = { ana: TestCompany; ben: TestCompany; reader: TestCompany };
let books: Books;

const TIME = String.raw`\d{2}/\d{2}/\d{4}, \d{1,2}:\d{2} [AP]M`;

async function write(company: TestCompany, date: string, narration: string, lines: Line[]): Promise<string> {
  const postings = lines.map(([account, number]) => ({ account, amount: { number, currency: "USD" } }));
  const data = await askBank(company, "mutation($input: TransactionInput!) { appendTransaction(input: $input) { txid } }", { input: { date, payee: "Shop", narration, metadata: [{ key: "ui-type", value: "journal" }], postings } });
  return (data.appendTransaction as { txid: string }).txid;
}

async function edit(company: TestCompany, txid: string, date: string, narration: string, lines: Line[]): Promise<string> {
  const postings = lines.map(([account, number]) => ({ account, amount: { number, currency: "USD" } }));
  const data = await askBank(company, "mutation($txid: TxId!, $input: TransactionInput!) { editTransaction(txid: $txid, input: $input) { txid } }", {
    txid,
    input: { date, payee: "Shop", narration, metadata: [{ key: "ui-type", value: "journal" }], postings }
  });
  return (data.editTransaction as { txid: string }).txid;
}

async function deleteOnNode(company: TestCompany, txid: string): Promise<void> {
  await askBank(company, "mutation($txid: TxId!) { deleteTransactions(items: [{ txid: $txid }]) { ok } }", { txid });
}

const office = (amount: string): Line[] => [
  ["Expenses:Office", amount],
  ["Assets:Bank:Checking", `-${amount}`]
];

test.beforeAll(async () => {
  const ana = await createCompanyOnNode({ role: "WRITE", personName: "Ana Writer" });
  for (const name of ["Assets:Bank:Checking", "Expenses:Office", "Equity:Opening-Balances"])
    await askBank(ana, 'mutation($name: String!) { openAccount(name: $name, date: "2026-01-01", currencies: ["USD"]) }', { name });
  await write(ana, "2026-01-02", "Opening balance", [
    ["Assets:Bank:Checking", "1000.00"],
    ["Equity:Opening-Balances", "-1000.00"]
  ]);
  books = { ana, ben: await grantKey(ana, "WRITE", "Ben Bookkeeper"), reader: await grantKey(ana, "READ", "Rae Reader") };
});

async function openWindow(page: Page, company: TestCompany, address: string, date: string): Promise<Locator> {
  await seedCompanies(page, [company]);
  await page.goto(address);
  await page.getByRole("button", { name: `${date}: open this transaction` }).click();
  const window = page.getByRole("dialog", { name: "Transaction" });
  await expect(window.getByRole("heading", { name: "History" })).toBeVisible();
  return window;
}

const ALL_DATES = "/app/transactions?reportPeriod=all_dates";
const CHECKING_REGISTER = "/app/register?account=Assets%3ABank%3AChecking";

/** A row of the checking register opened in place, for a key that can edit (part 3): the table, where its buttons are. */
async function openRegisterRow(page: Page, company: TestCompany, date: string): Promise<Locator> {
  await seedCompanies(page, [company]);
  await page.goto(CHECKING_REGISTER);
  await page.getByRole("button", { name: `${date}: open this transaction` }).click();
  const table = page.getByRole("table").first();
  await expect(table.getByRole("button", { name: "Save", exact: true })).toBeVisible();
  return table;
}

test("a read key sees the history, and no Delete", async ({ page }) => {
  await write(books.ana, "2026-02-01", "Stamps", office("5.00"));
  const window = await openWindow(page, books.reader, ALL_DATES, "02/01/2026");
  await expect(window.getByRole("button", { name: "Entered by Ana Writer" })).toBeVisible();
  await expect(window.getByRole("button", { name: "Delete", exact: true })).toHaveCount(0);
});

test("Delete from the Transactions list asks, deletes, says so, and the list reloads; its old link shows who deleted it", async ({ page }) => {
  const txid = await write(books.ana, "2026-02-02", "Paper", office("12.00"));
  let window = await openWindow(page, books.ben, ALL_DATES, "02/02/2026");
  await window.getByRole("button", { name: "Delete", exact: true }).click();
  const question = page.getByRole("dialog", { name: "Delete this transaction?" });
  await expect(question.getByText("It leaves your books and reports. Its history is kept.")).toBeVisible();
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(question).toHaveCount(0);

  await window.getByRole("button", { name: "Delete", exact: true }).click();
  await question.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Transaction deleted", { exact: true })).toBeVisible();
  await expect(window).toHaveCount(0);
  await expect(page.getByRole("button", { name: "02/02/2026: open this transaction" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "02/01/2026: open this transaction" })).toBeVisible();

  await page.goto(`${ALL_DATES}&txid=${txid}`);
  window = page.getByRole("dialog", { name: "Transaction" });
  await expect(window.getByText(new RegExp(`^Deleted by Ben Bookkeeper, ${TIME}$`)).first()).toBeVisible();
  await expect(window.getByText("Paper", { exact: true })).toBeVisible();
  await expect(window.getByRole("button", { name: "Delete", exact: true })).toHaveCount(0);
  await expect(window.getByRole("button", { name: "Reverse" })).toHaveCount(0);
  await expect(window.getByRole("button", { name: new RegExp(`^Deleted by Ben Bookkeeper, ${TIME}$`) })).toBeVisible();
  await expect(window.getByRole("button", { name: "Entered by Ana Writer" })).toBeVisible();
});

test("an edit shows in the history; an old link opens the entry as it is now; each line opens its version", async ({ page }) => {
  const first = await write(books.ana, "2026-02-03", "Pens", office("7.00"));
  await edit(books.ana, first, "2026-02-03", "Pens and paper", office("9.00"));
  await seedCompanies(page, [books.reader]);
  await page.goto(`${ALL_DATES}&txid=${first}`);
  const window = page.getByRole("dialog", { name: "Transaction" });
  await expect(window.getByText("Pens and paper", { exact: true })).toBeVisible();
  const lines = window.getByRole("listitem");
  await expect(lines.nth(0)).toHaveText(new RegExp(`^Edited by Ana Writer, ${TIME}$`));
  await expect(lines.nth(1)).toHaveText("Entered by Ana Writer");

  await window.getByRole("button", { name: "Entered by Ana Writer" }).click();
  await expect(window.getByText("Pens", { exact: true })).toBeVisible();
  await expect(window.getByText("$7.00").first()).toBeVisible();
  await expect(window.getByRole("heading", { name: "History" })).toHaveCount(0);
  await window.getByRole("button", { name: "Back to the transaction" }).click();
  await expect(window.getByText("Pens and paper", { exact: true })).toBeVisible();
});

test("a change by the node's operator key is by Operator", async ({ page }) => {
  const first = await write(books.ana, "2026-02-06", "Clips", office("3.00"));
  const operator: TestCompany = { ...books.ana, key: runningGlNode().operatorKey };
  const second = await edit(operator, first, "2026-02-06", "Clips, a box", office("4.00"));
  await deleteOnNode(operator, second);
  await seedCompanies(page, [books.reader]);
  await page.goto(`${ALL_DATES}&txid=${first}`);
  const window = page.getByRole("dialog", { name: "Transaction" });
  const lines = window.getByRole("listitem");
  await expect(lines.nth(0)).toHaveText(new RegExp(`^Deleted by Operator, ${TIME}$`));
  await expect(lines.nth(1)).toHaveText(new RegExp(`^Edited by Operator, ${TIME}$`));
  await expect(lines.nth(2)).toHaveText("Entered by Ana Writer");
});

test("changed or deleted by someone else while the window was open: Delete says so", async ({ page }) => {
  const changed = await write(books.ana, "2026-02-04", "Toner", office("30.00"));
  let window = await openWindow(page, books.ben, ALL_DATES, "02/04/2026");
  await edit(books.ana, changed, "2026-02-04", "Toner, two", office("60.00"));
  await window.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("dialog", { name: "Delete this transaction?" }).getByRole("button", { name: "Delete", exact: true }).click();
  await expect(window.getByRole("alert")).toContainText("Someone changed this transaction while you were editing it.");
  await expect(window.getByText("Toner", { exact: true })).toBeVisible();
  await window.getByRole("button", { name: "Show the latest" }).click();
  await expect(window.getByText("Toner, two", { exact: true })).toBeVisible();
  await expect(window.getByRole("alert")).toHaveCount(0);
  await window.getByRole("button", { name: "Close" }).click();

  const gone = await write(books.ana, "2026-02-05", "Ink", office("8.00"));
  window = await openWindow(page, books.ben, ALL_DATES, "02/05/2026");
  await deleteOnNode(books.ana, gone);
  await window.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("dialog", { name: "Delete this transaction?" }).getByRole("button", { name: "Delete", exact: true }).click();
  await expect(window.getByRole("alert")).toContainText("Someone deleted this transaction.");
  await expect(window.getByText(new RegExp(`^Deleted by Ana Writer, ${TIME}$`)).first()).toBeVisible();
  await expect(window.getByRole("button", { name: "Delete", exact: true })).toHaveCount(0);
});

test("Delete from the register and from P&L Detail: each reloads with the figures after", async ({ page }) => {
  await write(books.ana, "2026-03-01", "Desk", office("200.00"));
  await write(books.ana, "2026-03-02", "Chair", office("150.00"));

  // In the register, a key that can edit opens the row in place, with its Delete (part 3).
  let window = await openRegisterRow(page, books.ben, "03/01/2026");
  await window.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("dialog", { name: "Delete this transaction?" }).getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Transaction deleted", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "03/01/2026: open this transaction" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "03/02/2026: open this transaction" })).toBeVisible();

  window = await openWindow(page, books.ben, "/app/reports/pl-detail?reportPeriod=custom&from=2026-03-01&to=2026-03-31", "03/02/2026");
  await window.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("dialog", { name: "Delete this transaction?" }).getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Transaction deleted", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "03/02/2026: open this transaction" })).toHaveCount(0);
  const figures = (await askBank(books.ana, '{ incomeStatement(from: "2026-03-01", to: "2026-03-31") { expenses { account } } }')).incomeStatement as { expenses: unknown[] };
  expect(figures.expenses).toEqual([]);
});

test("a delete that would break a balance check says which, and changes nothing", async ({ page }) => {
  // seeded-checks: Assets:Bank holds 100.00 on 02/01/2026, as its first check says, from the opening balance.
  const writer = await grantKey(seededCompany("checks"), "WRITE", "E2E Checks writer");
  const window = await openWindow(page, writer, ALL_DATES, "01/02/2026");
  await window.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("dialog", { name: "Delete this transaction?" }).getByRole("button", { name: "Delete", exact: true }).click();
  await expect(window.getByRole("alert")).toHaveText("This would break a balance check on Assets › Bank dated 02/01/2026.");
  await expect(window.getByRole("button", { name: "Delete", exact: true })).toBeVisible();
});

// From the bank (docs/parity/editing.md, *Deleting one from the bank*), against Plaid's sandbox.

function bankBooks(): BankTestCompany {
  const company = bankCompany("entry-delete");
  test.skip(company === null, "Plaid's sandbox credentials aren't in .env (E2E_PLAID_CLIENT_ID, E2E_PLAID_SECRET)");
  return company as BankTestCompany;
}

type Waiting = { transactionId: string; date: string };

async function waiting(company: TestCompany): Promise<Waiting[]> {
  return ((await askBank(company, "{ bankInbox(first: 1000) { transactions { transactionId date } } }")).bankInbox as { transactions: Waiting[] }).transactions;
}

async function ignored(company: TestCompany): Promise<string[]> {
  const page = (await askBank(company, "{ ignoredBankTransactions(first: 1000) { transactions { transactionId } } }")).ignoredBankTransactions as { transactions: { transactionId: string }[] };
  return page.transactions.map((each) => each.transactionId);
}

/** Books a waiting bank transaction to Expenses:Office; its date, as the window's button names it. */
async function book(company: BankTestCompany, transaction: Waiting): Promise<string> {
  await askBank(company.writer, "mutation($id: String!) { classifyBankTransactions(items: [{ transactionId: $id, account: \"Expenses:Office\" }]) { ok } }", { id: transaction.transactionId });
  const [year, month, day] = transaction.date.split("-");
  return `${month}/${day}/${year}`;
}

let sandbox: SandboxBank | null = null;

test("deleting one from the bank asks where it goes: Back to Pending puts it back; Exclude it excludes it", async ({ page }) => {
  const company = bankBooks();
  sandbox = await connectSandboxBank(company);
  await mapSandboxAccount(company, sandbox, "Plaid Checking", "Assets:Bank:Checking");
  await fillInbox(company, sandbox);
  // Two of different dates, so each has a button of its own.
  const inbox = await waiting(company.writer);
  const first = inbox[0];
  const second = inbox.find((each) => each.date !== first.date) as Waiting;

  const firstDate = await book(company, first);
  let window = await openRegisterRow(page, company.writer, firstDate);
  await window.getByRole("button", { name: "Delete", exact: true }).click();
  const question = page.getByRole("dialog", { name: "Delete this transaction?" });
  await expect(question.getByRole("radio", { name: "Back to Pending" })).toBeChecked();
  await expect(question.getByRole("radio", { name: "Exclude it" })).not.toBeChecked();
  await question.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Transaction deleted. It's back in Pending.")).toBeVisible();
  expect((await waiting(company.writer)).map((each) => each.transactionId)).toContain(first.transactionId);

  const secondDate = await book(company, second);
  window = await openRegisterRow(page, company.writer, secondDate);
  await window.getByRole("button", { name: "Delete", exact: true }).click();
  await question.getByRole("radio", { name: "Exclude it" }).check();
  await question.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Transaction deleted and excluded.")).toBeVisible();
  expect(await ignored(company.writer)).toContain(second.transactionId);
});

test("one deleted back to Pending and posted again says so; with its bank account no longer mapped, only Exclude it works", async ({ page }) => {
  const company = bankBooks();
  test.skip(sandbox === null, "needs the bank the test before connected");
  const bank = sandbox as SandboxBank;
  // The oldest waiting is the one the test before sent back to Pending: posted again here.
  const transaction = (await waiting(company.writer))[0];
  const date = await book(company, transaction);
  const checking = bank.accounts.find((each) => each.name === "Plaid Checking");
  await askBank(company.admin, "mutation($item: String!, $account: String!) { unmapBankAccount(itemId: $item, accountId: $account) { itemId } }", { item: bank.itemId, account: checking?.accountId });

  const window = await openWindow(page, company.writer, ALL_DATES, date);
  const lines = window.getByRole("listitem");
  await expect(lines.nth(0)).toHaveText(new RegExp(`^Posted again from Bank transactions by Bank Writer, ${TIME}$`));
  await expect(lines.nth(1)).toHaveText(new RegExp(`^Deleted by Bank Writer, ${TIME}$`));
  await expect(lines.nth(2)).toHaveText("Entered by Bank Writer");
  await window.getByRole("button", { name: "Delete", exact: true }).click();
  const question = page.getByRole("dialog", { name: "Delete this transaction?" });
  await question.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(window.getByRole("alert")).toHaveText("This bank isn't connected, so it can't go back to Pending.");

  await window.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(question.getByRole("radio", { name: "Back to Pending" })).toHaveCount(0);
  await expect(question.getByRole("radio", { name: "Exclude it" })).toBeChecked();
  await expect(question.getByText("This bank isn't connected, so it can't go back to Pending.")).toBeVisible();
  await question.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Transaction deleted and excluded.")).toBeVisible();
  // gl-node lists an account's ignored transactions while the account is mapped.
  await mapSandboxAccount(company, bank, "Plaid Checking", "Assets:Bank:Checking");
  expect(await ignored(company.writer)).toContain(transaction.transactionId);
});
