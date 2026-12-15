import { expect, type Locator, type Page } from "@playwright/test";

import { askBank, bankCompany, connectSandboxBank, fillInbox, mapSandboxAccount, type BankTestCompany } from "@tests/e2e/bank-companies";
import { createCompanyOnNode, grantKey, seedCompanies, test, type TestCompany } from "@tests/e2e/companies";

// Editing part 3 on gl-node 0.10.0 (docs/parity/editing.md): a transaction
// in the register's own row. One company for the lot (the test node serves
// at most 100): entries written by Ana through the API, changed by Ben in
// the register; the tests run in order.

test.describe.configure({ mode: "default" });

type Books = { ana: TestCompany; ben: TestCompany; reader: TestCompany };
let books: Books;

const CHECKING = "/app/register?account=Assets%3ABank%3AChecking";
const ENTRY_FIELDS = "txid date flag payee narration tags links metadata { key value } postings { account amount { number currency } bankLine metadata { key value } }";

type Entry = {
  txid: string;
  flag: string;
  payee: string | null;
  narration: string | null;
  tags: string[];
  links: string[];
  metadata: { key: string; value: string }[];
  postings: { account: string; amount: { number: string; currency: string }; bankLine: boolean; metadata: { key: string; value: string }[] }[];
};

type Line = [string, string, string?, { key: string; value: string }[]?];

async function write(company: TestCompany, date: string, payee: string, narration: string, type: string, lines: Line[], extra: Record<string, unknown> = {}): Promise<string> {
  const postings = lines.map(([account, number, currency = "USD", metadata = []]) => ({ account, amount: { number, currency }, metadata }));
  const data = await askBank(company, "mutation($input: TransactionInput!) { appendTransaction(input: $input) { txid } }", { input: { date, payee, narration, metadata: [{ key: "ui-type", value: type }], postings, ...extra } });
  return (data.appendTransaction as { txid: string }).txid;
}

/** The entry as gl-node holds it now, by its memo. */
async function entry(company: TestCompany, narration: string): Promise<Entry> {
  const journal = (await askBank(company, `{ journal(limit: 100) { ${ENTRY_FIELDS} } }`)).journal as Entry[];
  const found = journal.find((each) => each.narration === narration);
  if (!found) throw new Error(`No entry "${narration}" in ${JSON.stringify(journal.map((each) => each.narration))}`);
  return found;
}

const keys = (metadata: { key: string; value: string }[]) => Object.fromEntries(metadata.filter((each) => each.key.startsWith("ui-")).map((each) => [each.key, each.value]));

test.beforeAll(async () => {
  const ana = await createCompanyOnNode({ personName: "Ana Admin" });
  for (const [name, type] of [
    ["Assets:Bank:Checking", "bank"],
    ["Equity:Owner", "equity"],
    ["Income:Sales", "income"],
    ["Expenses:Office", "expenses"],
    ["Expenses:Fees", "expenses"],
    ["Expenses:Travel", "expenses"],
    ["Assets:Euro", "other-current-asset"]
  ])
    await askBank(ana, 'mutation($name: String!, $type: String!) { openAccount(name: $name, date: "2026-01-01", metadata: [{ key: "ui-type", value: $type }]) }', { name, type });
  await write(ana, "2026-01-02", "Owner", "Opening balance", "deposit", [
    ["Assets:Bank:Checking", "5000.00"],
    ["Equity:Owner", "-5000.00"]
  ]);
  books = { ana, ben: await grantKey(ana, "WRITE", "Ben Bookkeeper"), reader: await grantKey(ana, "READ", "Rae Reader") };
});

async function openRegister(page: Page, company: TestCompany): Promise<Locator> {
  await seedCompanies(page, [company]);
  await page.goto(CHECKING);
  const table = page.getByRole("table").first();
  await expect(table.getByText("Opening balance")).toBeVisible();
  return table;
}

/** Clicks the row with this text: a key that can edit opens it in place. */
async function openRow(table: Locator, text: string): Promise<void> {
  await table.getByRole("row").filter({ hasText: text }).getByRole("button", { name: /: open this transaction$/ }).click();
}

/** The order these memos' rows are in, top first. */
async function memoOrder(table: Locator, memos: string[]): Promise<(string | undefined)[]> {
  const texts = await table.getByRole("row").filter({ hasText: new RegExp(memos.join("|")) }).allInnerTexts();
  return texts.map((text) => memos.find((memo) => text.includes(memo)));
}

test("a read key's click opens the transaction's window", async ({ page }) => {
  await write(books.ana, "2026-02-01", "Post office", "Stamps", "check", [
    ["Assets:Bank:Checking", "-5.00"],
    ["Expenses:Office", "5.00"]
  ]);
  const table = await openRegister(page, books.reader);
  await openRow(table, "Stamps");
  await expect(page.getByRole("dialog", { name: "Transaction" }).getByRole("heading", { name: "History" })).toBeVisible();
  await expect(page).toHaveURL(/txid=[0-9a-f]{64}/);
  await expect(table.getByRole("button", { name: "Save", exact: true })).toHaveCount(0);
});

test("a write key's click opens the row in place, filled in; a change saves, keeps the rest and its place within its day", async ({ page }) => {
  await write(books.ana, "2026-03-02", "Cafe", "Morning coffee", "expense", [
    ["Assets:Bank:Checking", "-4.00"],
    ["Expenses:Office", "4.00"]
  ]);
  await write(
    books.ana,
    "2026-03-02",
    "Staples",
    "Printer ink",
    "check",
    [
      ["Assets:Bank:Checking", "-80.00"],
      ["Expenses:Office", "80.00", "USD", [{ key: "ui-memo", value: "Ink cartridges" }]]
    ],
    { flag: "!", tags: ["office"], metadata: [{ key: "ui-type", value: "check" }, { key: "ui-ref", value: "1041" }, { key: "ui-id", value: "staples-1" }] }
  );
  await write(books.ana, "2026-03-02", "Taxi", "Evening taxi", "expense", [
    ["Assets:Bank:Checking", "-20.00"],
    ["Expenses:Travel", "20.00"]
  ]);
  const table = await openRegister(page, books.ben);
  const day = ["Morning coffee", "Printer ink", "Evening taxi"];
  const order = await memoOrder(table, day);
  expect(order).toHaveLength(3);

  await openRow(table, "Printer ink");
  await expect(table.getByLabel("Date", { exact: true })).toHaveValue("2026-03-02");
  await expect(table.getByLabel("Ref No.", { exact: true })).toHaveValue("1041");
  await expect(table.getByLabel("Type", { exact: true })).toHaveValue("Check");
  await expect(table.getByLabel("Type", { exact: true })).toBeDisabled();
  await expect(table.getByRole("combobox", { name: "Payee" })).toHaveValue("Staples");
  await expect(table.getByRole("combobox", { name: "Account" })).toHaveValue("Office");
  await expect(table.getByLabel("Memo", { exact: true })).toHaveValue("Printer ink");
  await expect(table.getByLabel("Payment", { exact: true })).toHaveValue("80.00");
  await expect(table.getByLabel("Deposit", { exact: true })).toBeDisabled();
  for (const name of ["Delete", "Edit", "Cancel", "Save"]) await expect(table.getByRole("button", { name, exact: true })).toBeVisible();

  await table.getByRole("combobox", { name: "Payee" }).fill("Staples Inc");
  await table.getByLabel("Payment", { exact: true }).fill("95");
  await table.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Changes saved", { exact: true })).toBeVisible();
  await expect(table.getByRole("button", { name: "Save", exact: true })).toHaveCount(0);
  await expect(table.getByRole("row").filter({ hasText: "Staples Inc" })).toContainText("$95.00");
  expect(await memoOrder(table, day)).toEqual(order);

  const saved = await entry(books.ana, "Printer ink");
  expect([saved.payee, saved.flag, saved.tags]).toEqual(["Staples Inc", "!", ["office"]]);
  expect(keys(saved.metadata)).toEqual({ "ui-type": "check", "ui-ref": "1041", "ui-id": "staples-1" });
  expect(saved.postings.map((posting) => [posting.account, posting.amount.number, keys(posting.metadata)])).toEqual([
    ["Assets:Bank:Checking", "-95.00", {}],
    ["Expenses:Office", "95.00", { "ui-memo": "Ink cartridges" }]
  ]);
});

test("closing with changes asks first: Keep editing stays, Discard closes; with none it closes at once; another row asks too", async ({ page }) => {
  const table = await openRegister(page, books.ben);
  await openRow(table, "Morning coffee");
  await table.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(table.getByLabel("Memo", { exact: true })).toHaveCount(0);

  await openRow(table, "Morning coffee");
  await table.getByLabel("Memo", { exact: true }).fill("Morning coffee, two");
  await table.getByRole("button", { name: "Cancel", exact: true }).click();
  const question = page.getByRole("dialog", { name: "Discard your changes?" });
  await expect(question.getByText("What you typed won't be kept.")).toBeVisible();
  await question.getByRole("button", { name: "Keep editing" }).click();
  await expect(table.getByLabel("Memo", { exact: true })).toHaveValue("Morning coffee, two");
  await page.keyboard.press("Escape");
  await question.getByRole("button", { name: "Discard" }).click();
  await expect(table.getByLabel("Memo", { exact: true })).toHaveCount(0);
  await expect(table.getByText("Morning coffee", { exact: true })).toBeVisible();

  await openRow(table, "Morning coffee");
  await table.getByLabel("Memo", { exact: true }).fill("Morning coffee, three");
  await openRow(table, "Evening taxi");
  await question.getByRole("button", { name: "Discard" }).click();
  await expect(table.getByLabel("Memo", { exact: true })).toHaveValue("Evening taxi");
});

test("a split opens with its lines and saves a line's description; one that doesn't fit opens the form; Edit opens it too", async ({ page }) => {
  await write(books.ana, "2026-04-01", "Shop", "Payout", "deposit", [
    ["Assets:Bank:Checking", "97.00"],
    ["Income:Sales", "-100.00", "USD", [{ key: "ui-memo", value: "Order 7" }]],
    ["Expenses:Fees", "3.00"]
  ]);
  const euros = await write(books.ana, "2026-04-02", "Travel desk", "Trip", "journal", [
    ["Assets:Bank:Checking", "-20.00"],
    ["Expenses:Travel", "20.00"],
    ["Assets:Euro", "-5.00", "EUR"],
    ["Expenses:Travel", "5.00", "EUR"]
  ]);
  const table = await openRegister(page, books.ben);
  await openRow(table, "Payout");
  await expect(table.getByLabel("Deposit", { exact: true })).toHaveValue("97.00");
  await expect(table.getByLabel("Amount, line 1")).toHaveValue("100.00");
  await expect(table.getByLabel("Amount, line 2")).toHaveValue("-3.00");
  await expect(table.getByLabel("Description, line 1")).toHaveValue("Order 7");
  await table.getByLabel("Description, line 1").fill("Order 8");
  await table.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Changes saved", { exact: true })).toBeVisible();
  expect((await entry(books.ana, "Payout")).postings.map((posting) => keys(posting.metadata))).toEqual([{}, { "ui-memo": "Order 8" }, {}]);

  await openRow(table, "Trip");
  await expect(page).toHaveURL(`/app/journal?edit=${euros}`);
  await expect(page.getByLabel("Line 3 account")).toBeVisible();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page).toHaveURL(CHECKING);

  await openRow(page.getByRole("table").first(), "Stamps");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/journal\?edit=/);
  await expect(page.getByLabel("Memo")).toHaveValue("Stamps");
});

test("Delete in the row asks, deletes, and the register reads again", async ({ page }) => {
  const table = await openRegister(page, books.ben);
  await openRow(table, "Stamps");
  await table.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("dialog", { name: "Delete this transaction?" }).getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Transaction deleted", { exact: true })).toBeVisible();
  await expect(table.getByText("Stamps", { exact: true })).toHaveCount(0);
  await expect(table.getByLabel("Memo", { exact: true })).toHaveCount(0);
});

test("changed by someone else meanwhile: says so, keeps what was typed, and Show the latest loads theirs", async ({ page }) => {
  const txid = await write(books.ana, "2026-05-01", "Printer", "Toner", "check", [
    ["Assets:Bank:Checking", "-30.00"],
    ["Expenses:Office", "30.00"]
  ]);
  const table = await openRegister(page, books.ben);
  await openRow(table, "Toner");
  await table.getByRole("combobox", { name: "Payee" }).fill("Printer shop");
  await askBank(books.ana, "mutation($txid: TxId!, $input: TransactionInput!) { editTransaction(txid: $txid, input: $input) { txid } }", {
    txid,
    input: { date: "2026-05-01", payee: "Printer", narration: "Toner, two", metadata: [{ key: "ui-type", value: "check" }], postings: [{ account: "Assets:Bank:Checking", amount: { number: "-60.00", currency: "USD" } }, { account: "Expenses:Office", amount: { number: "60.00", currency: "USD" } }] }
  });
  await table.getByRole("button", { name: "Save", exact: true }).click();
  await expect(table.getByRole("alert")).toContainText("Someone changed this transaction while you were editing it.");
  await expect(table.getByRole("combobox", { name: "Payee" })).toHaveValue("Printer shop");
  await table.getByRole("button", { name: "Show the latest" }).click();
  await expect(table.getByLabel("Memo", { exact: true })).toHaveValue("Toner, two");
  await expect(table.getByLabel("Payment", { exact: true })).toHaveValue("60.00");
  await expect(table.getByRole("combobox", { name: "Payee" })).toHaveValue("Printer");
});

// From the bank (docs/parity/editing.md, *Editing one from the bank*), against Plaid's sandbox.

test("one from the bank: its date and amount are greyed and say why; the rest changes, and it stays posted", async ({ page }, testInfo) => {
  const company = bankCompany("register-edit");
  test.skip(company === null, "Plaid's sandbox credentials aren't in .env (E2E_PLAID_CLIENT_ID, E2E_PLAID_SECRET)");
  const bank = company as BankTestCompany;
  testInfo.setTimeout(90_000);
  const sandbox = await connectSandboxBank(bank);
  await mapSandboxAccount(bank, sandbox, "Plaid Checking", "Assets:Bank:Checking");
  await fillInbox(bank, sandbox);
  const inbox = ((await askBank(bank.writer, "{ bankInbox(first: 1000) { transactions { transactionId date } } }")).bankInbox as { transactions: { transactionId: string; date: string }[] }).transactions;
  const alone = inbox.find((each) => inbox.filter((other) => other.date === each.date).length === 1);
  if (!alone) throw new Error("No bank transaction alone on its date");
  await askBank(bank.writer, 'mutation($id: String!) { classifyBankTransactions(items: [{ transactionId: $id, account: "Expenses:Office" }]) { ok } }', { id: alone.transactionId });
  const [year, month, day] = alone.date.split("-");

  await seedCompanies(page, [bank.writer]);
  await page.goto(CHECKING);
  const table = page.getByRole("table").first();
  await table.getByRole("button", { name: `${month}/${day}/${year}: open this transaction` }).click();
  await expect(table.getByLabel("Date", { exact: true })).toBeDisabled();
  await expect(table.getByText("The date and amount come from your bank.")).toBeVisible();
  await expect(table.getByLabel("Payment", { exact: true })).toBeDisabled();
  await expect(table.getByLabel("Deposit", { exact: true })).toBeDisabled();
  await expect(table.getByRole("combobox", { name: "Account" })).toBeEnabled();

  await table.getByRole("combobox", { name: "Payee" }).fill("Corner shop");
  await table.getByLabel("Memo", { exact: true }).fill("Supplies");
  await table.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Changes saved", { exact: true })).toBeVisible();
  const journal = (await askBank(bank.writer, `{ journal(limit: 1000) { ${ENTRY_FIELDS} } }`)).journal as Entry[];
  const saved = journal.find((each) => each.payee === "Corner shop");
  expect(saved?.narration).toBe("Supplies");
  expect(saved?.postings.find((posting) => posting.account === "Assets:Bank:Checking")?.bankLine).toBe(true);
  expect(saved?.links.some((link) => link.startsWith("plaid-"))).toBe(true);
});
