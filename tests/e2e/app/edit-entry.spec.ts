import { expect, type Locator, type Page } from "@playwright/test";

import { addToBooks, askBank, bankCompany, connectSandboxBank, fillInbox, mapSandboxAccount, type BankTestCompany } from "@tests/e2e/bank-companies";
import { createCompanyOnNode, grantKey, seedCompanies, test, type TestCompany } from "@tests/e2e/companies";
import { seededCompany } from "@tests/e2e/seeded-books";

// Editing part 2 on gl-node 0.10.0 (docs/parity/editing.md): a transaction
// in the Journal Entry form. One company for the lot (the test node serves
// at most 100): entries written by Ana, through the API or its `.bean` (a
// total price, which the API can't write), changed by Ben from the app;
// the tests run in order.

test.describe.configure({ mode: "default" });

type Books = { ana: TestCompany; ben: TestCompany; reader: TestCompany };
let books: Books;

const TIME = String.raw`\d{2}/\d{2}/\d{4}, \d{1,2}:\d{2} [AP]M`;
const ALL_DATES = "/app/transactions?reportPeriod=all_dates";
const ENTRY_FIELDS = "txid date flag payee narration tags links metadata { key value } postings { account amount { number currency } cost { number currency } price { number currency } totalPrice bankLine metadata { key value } }";

type Entry = {
  txid: string;
  date: string;
  flag: string;
  payee: string | null;
  narration: string | null;
  tags: string[];
  links: string[];
  metadata: { key: string; value: string }[];
  postings: { account: string; amount: { number: string; currency: string }; cost: { number: string } | null; price: { number: string; currency: string } | null; totalPrice: boolean; bankLine: boolean; metadata: { key: string; value: string }[] }[];
};

type Posting = { account: string; amount: { number: string; currency: string }; cost?: { number: string; currency: string }; metadata?: { key: string; value: string }[] };

async function write(company: TestCompany, input: Record<string, unknown>): Promise<string> {
  const data = await askBank(company, "mutation($input: TransactionInput!) { appendTransaction(input: $input) { txid } }", { input });
  return (data.appendTransaction as { txid: string }).txid;
}

const usd = (account: string, number: string, extra: Partial<Posting> = {}): Posting => ({ account, amount: { number, currency: "USD" }, ...extra });

async function simple(company: TestCompany, date: string, narration: string, amount: string): Promise<string> {
  return write(company, { date, narration, metadata: [{ key: "ui-type", value: "journal" }], postings: [usd("Expenses:Office", amount), usd("Assets:Bank:Checking", `-${amount}`)] });
}

/** The entry as gl-node holds it now, by its description. */
async function entry(company: TestCompany, narration: string): Promise<Entry> {
  const journal = (await askBank(company, `{ journal(limit: 100) { ${ENTRY_FIELDS} } }`)).journal as Entry[];
  const found = journal.find((each) => each.narration === narration);
  if (!found) throw new Error(`No entry "${narration}" in ${JSON.stringify(journal.map((each) => each.narration))}`);
  return found;
}

/** What the form said (the page has another alert, Next's route announcer). */
const said = (page: Page) => page.getByRole("dialog", { name: /^Journal Entry/ }).getByRole("alert");

const keys = (metadata: { key: string; value: string }[]) => Object.fromEntries(metadata.filter((each) => each.key.startsWith("ui-")).map((each) => [each.key, each.value]));

test.beforeAll(async () => {
  const ana = await createCompanyOnNode({ role: "WRITE", personName: "Ana Writer" });
  // A total price comes only from the `.bean`; the accounts with it.
  await addToBooks(
    ana,
    `
2026-01-01 open Assets:Bank:Checking USD
2026-01-01 open Expenses:Office USD
2026-01-01 open Expenses:Travel USD
2026-01-01 open Equity:Opening-Balances USD
2026-01-01 open Assets:Brokerage
2026-01-01 open Assets:Euro

2026-01-02 * "Owner" "Opening balance"
  Assets:Bank:Checking  5000.00 USD
  Equity:Opening-Balances  -5000.00 USD

2026-01-05 * "Exchange" "Euros bought"
  Assets:Euro  100.00 EUR @@ 110.00 USD
  Assets:Bank:Checking  -110.00 USD
`
  );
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

/** The form, opened from its address. */
async function openEdit(page: Page, company: TestCompany, txid: string): Promise<Locator> {
  await seedCompanies(page, [company]);
  await page.goto(`/app/journal?edit=${txid}`);
  await expect(page.getByLabel("Line 1 account")).toBeVisible();
  return page.getByRole("dialog").first();
}

async function chooseAccount(page: Page, line: number, account: string): Promise<void> {
  const field = page.getByLabel(`Line ${line} account`);
  await field.click();
  await field.fill(account.split(":").at(-1) ?? account);
  await page.getByRole("listbox").getByRole("option", { name: account.split(":").join(" › ") }).click();
}

test("a new entry takes a payee and each line's description", async ({ page }) => {
  await seedCompanies(page, [books.ben]);
  await page.goto("/app/journal");
  await page.getByLabel("Journal date").fill("2026-02-01");
  await page.getByLabel("Payee").fill("Post office");
  await chooseAccount(page, 1, "Expenses:Office");
  await page.getByLabel("Line 1 debit").fill("5.00");
  await page.getByLabel("Line 1 description").fill("Stamps");
  await chooseAccount(page, 2, "Assets:Bank:Checking");
  await page.getByLabel("Line 2 credit").fill("5.00");
  await page.getByLabel("Memo").fill("Postage");
  await page.getByRole("button", { name: "More save options" }).click();
  await page.getByRole("menuitem", { name: "Save and close" }).click();
  await expect(page.getByText("Journal entry saved", { exact: true })).toBeVisible();
  const saved = await entry(books.ana, "Postage");
  expect(saved.payee).toBe("Post office");
  expect(keys(saved.postings[0].metadata)).toEqual({ "ui-memo": "Stamps" });
});

test("a read key has no Edit", async ({ page }) => {
  const window = await openWindow(page, books.reader, ALL_DATES, "02/01/2026");
  await expect(window.getByRole("button", { name: "Entered by Ben Bookkeeper" })).toBeVisible();
  await expect(window.getByRole("button", { name: "Edit", exact: true })).toHaveCount(0);
});

test("Edit opens the form filled in; saved, it says so and goes back to the window, with what the form doesn't show kept", async ({ page }) => {
  const txid = await write(books.ana, {
    date: "2026-02-02",
    flag: "!",
    payee: "Stationers",
    narration: "Paper",
    tags: ["office"],
    links: ["po-7"],
    metadata: [
      { key: "ui-type", value: "journal" },
      { key: "ui-ref", value: "41" },
      { key: "ui-class", value: "west" }
    ],
    postings: [
      usd("Expenses:Office", "12.00", {
        metadata: [
          { key: "ui-memo", value: "Reams" },
          { key: "ui-dept", value: "admin" }
        ]
      }),
      usd("Assets:Bank:Checking", "-12.00")
    ]
  });
  const window = await openWindow(page, books.ben, ALL_DATES, "02/02/2026");
  await window.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/app/journal\\?edit=${txid}$`));
  await expect(page.getByRole("dialog", { name: "Journal Entry #41" })).toBeVisible();
  await expect(page.getByLabel("Journal date")).toHaveValue("2026-02-02");
  await expect(page.getByLabel("Payee")).toHaveValue("Stationers");
  await expect(page.getByLabel("Memo")).toHaveValue("Paper");
  await expect(page.getByLabel("Line 1 account")).toHaveValue("Expenses › Office");
  await expect(page.getByLabel("Line 1 debit")).toHaveValue("12.00");
  await expect(page.getByLabel("Line 1 description")).toHaveValue("Reams");
  await expect(page.getByLabel("Line 2 credit")).toHaveValue("12.00");
  // An edit has no Clear, Save and new or Save and Reverse.
  for (const name of ["Clear", "Save and new", "Save and Reverse"]) await expect(page.getByRole("button", { name, exact: true })).toHaveCount(0);

  await page.getByLabel("Line 1 debit").fill("15.00");
  await page.getByLabel("Line 2 credit").fill("15.00");
  await page.getByLabel("Payee").fill("Paper Co");
  await page.getByRole("button", { name: "Save and close" }).click();
  await expect(page.getByText("Changes saved", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`txid=${txid}`));
  const reopened = page.getByRole("dialog", { name: "Transaction" });
  await expect(reopened.getByText("Paper Co", { exact: true })).toBeVisible();
  await expect(reopened.getByRole("listitem").first()).toHaveText(new RegExp(`^Edited by Ben Bookkeeper, ${TIME}$`));

  const saved = await entry(books.ana, "Paper");
  expect([saved.flag, saved.payee, saved.tags, saved.links]).toEqual(["!", "Paper Co", ["office"], ["po-7"]]);
  expect(keys(saved.metadata)).toEqual({ "ui-class": "west", "ui-ref": "41", "ui-type": "journal" });
  expect(saved.postings.map((posting) => [posting.account, posting.amount.number, keys(posting.metadata)])).toEqual([
    ["Expenses:Office", "15.00", { "ui-dept": "admin", "ui-memo": "Reams" }],
    ["Assets:Bank:Checking", "-15.00", {}]
  ]);
});

test("closing with changes asks first: Keep editing stays, Discard keeps the entry as it was; with none it closes at once", async ({ page }) => {
  await simple(books.ana, "2026-02-03", "Pens", "7.00");
  const window = await openWindow(page, books.ben, ALL_DATES, "02/03/2026");
  await window.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.getByLabel("Memo")).toHaveValue("Pens");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("dialog", { name: "Transaction" })).toBeVisible();

  await page.getByRole("dialog", { name: "Transaction" }).getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByLabel("Memo").fill("Pens, blue");
  await page.getByRole("button", { name: "Cancel" }).click();
  const question = page.getByRole("dialog", { name: "Discard your changes?" });
  await expect(question.getByText("What you typed won't be kept.")).toBeVisible();
  await question.getByRole("button", { name: "Keep editing" }).click();
  await expect(page.getByLabel("Memo")).toHaveValue("Pens, blue");
  await page.getByRole("button", { name: "Close form" }).click();
  await question.getByRole("button", { name: "Discard" }).click();
  await expect(page.getByRole("dialog", { name: "Transaction" }).getByText("Pens", { exact: true })).toBeVisible();
  expect((await entry(books.ana, "Pens")).postings[0].amount.number).toBe("7.00");
});

test("several currencies and a cost: each line has its currency and each currency its total; the cost's amount is greyed and kept", async ({ page }) => {
  const txid = await write(books.ana, {
    date: "2026-02-04",
    narration: "Shares",
    postings: [{ account: "Assets:Brokerage", amount: { number: "10", currency: "AAPL" }, cost: { number: "150.00", currency: "USD" } }, usd("Assets:Bank:Checking", "-1500.00")]
  });
  await openEdit(page, books.ben, txid);
  await expect(page.getByLabel("Currency", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Line 1 currency")).toHaveValue("AAPL");
  await expect(page.getByLabel("Line 2 currency")).toHaveValue("USD");
  await expect(page.getByLabel("Line 1 debit")).toBeDisabled();
  await expect(page.getByText("Cost $150.00")).toBeVisible();
  await expect(page.getByRole("row", { name: /^Total AAPL/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /^Total USD/ })).toContainText("$1,500.00");
  await expect(page.getByRole("button", { name: "Copy line 1" })).toHaveCount(0);

  await page.getByLabel("Line 2 description").fill("Broker");
  await page.getByLabel("Memo").fill("Shares bought");
  await page.getByRole("button", { name: "Save and close" }).click();
  await expect(page.getByText("Changes saved", { exact: true })).toBeVisible();
  // Opened from its address, it goes to the Transactions list.
  await expect(page).toHaveURL(/\/app\/transactions/);
  const saved = await entry(books.ana, "Shares bought");
  expect(saved.postings.map((posting) => [posting.account, posting.amount.number, posting.amount.currency, posting.cost?.number ?? null, keys(posting.metadata)])).toEqual([
    ["Assets:Brokerage", "10", "AAPL", "150.00", {}],
    ["Assets:Bank:Checking", "-1500.00", "USD", null, { "ui-memo": "Broker" }]
  ]);
});

test("a total price: the line is greyed whole with no remove, says why, and is kept", async ({ page }) => {
  const bought = await entry(books.ana, "Euros bought");
  await openEdit(page, books.ben, bought.txid);
  await expect(page.getByLabel("Line 1 account")).toBeDisabled();
  await expect(page.getByLabel("Line 1 debit")).toBeDisabled();
  await expect(page.getByLabel("Line 1 description")).toBeDisabled();
  await expect(page.getByRole("button", { name: "Delete line 1" })).toBeDisabled();
  await expect(page.getByText("This line has a total price, so it can't change. To change it, delete the transaction and enter it again.")).toBeVisible();
  await expect(page.getByText("Total price $110.00")).toBeVisible();

  await page.getByLabel("Memo").fill("Euros for the trip");
  await page.getByRole("button", { name: "Save and close" }).click();
  await expect(page.getByText("Changes saved", { exact: true })).toBeVisible();
  const saved = await entry(books.ana, "Euros for the trip");
  expect(saved.postings[0]).toMatchObject({ account: "Assets:Euro", amount: { number: "100.00", currency: "EUR" }, price: { number: "110.00", currency: "USD" }, totalPrice: true });
});

test("changed by someone else meanwhile: says so, keeps what was typed, and Show the latest loads theirs; deleted: says so", async ({ page }) => {
  const txid = await simple(books.ana, "2026-02-05", "Toner", "30.00");
  await openEdit(page, books.ben, txid);
  await askBank(books.ana, "mutation($txid: TxId!, $input: TransactionInput!) { editTransaction(txid: $txid, input: $input) { txid } }", {
    txid,
    input: { date: "2026-02-05", narration: "Toner, two", metadata: [{ key: "ui-type", value: "journal" }], postings: [usd("Expenses:Office", "60.00"), usd("Assets:Bank:Checking", "-60.00")] }
  });
  await page.getByLabel("Memo").fill("Toner, black");
  await page.getByRole("button", { name: "Save and close" }).click();
  await expect(said(page)).toHaveText("Someone changed this transaction while you were editing it.");
  await expect(page.getByLabel("Memo")).toHaveValue("Toner, black");
  await page.getByRole("button", { name: "Show the latest" }).click();
  await expect(page.getByLabel("Memo")).toHaveValue("Toner, two");
  await expect(page.getByLabel("Line 1 debit")).toHaveValue("60.00");

  const current = await entry(books.ana, "Toner, two");
  await askBank(books.ana, "mutation($txid: TxId!) { deleteTransactions(items: [{ txid: $txid }]) { ok } }", { txid: current.txid });
  await page.getByLabel("Memo").fill("Toner, gone");
  await page.getByRole("button", { name: "Save and close" }).click();
  await expect(said(page)).toHaveText("Someone deleted this transaction.");
  await expect(page.getByLabel("Memo")).toHaveValue("Toner, gone");
});

test("More: History opens the window over the form; Delete asks, deletes and leaves", async ({ page }) => {
  await simple(books.ana, "2026-02-06", "Ink", "8.00");
  const window = await openWindow(page, books.ben, ALL_DATES, "02/06/2026");
  await window.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("menuitem", { name: "History" }).click();
  const history = page.getByRole("dialog", { name: "Transaction" });
  await expect(history.getByRole("button", { name: "Entered by Ana Writer" })).toBeVisible();
  await expect(history.getByRole("button", { name: "Edit", exact: true })).toHaveCount(0);
  await expect(history.getByRole("button", { name: "Delete", exact: true })).toHaveCount(0);
  await history.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("dialog", { name: "Delete this transaction?" }).getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Transaction deleted", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "02/06/2026: open this transaction" })).toHaveCount(0);
});

test("an edit that would break a balance check says which, and changes nothing", async ({ page }) => {
  // seeded-checks: Assets:Bank holds 100.00 on 02/01/2026, as its first check says, from the opening balance.
  const writer = await grantKey(seededCompany("checks"), "WRITE", "E2E Checks editor");
  const window = await openWindow(page, writer, ALL_DATES, "01/02/2026");
  await window.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByLabel("Line 1 debit").fill("150.00");
  await page.getByLabel("Line 2 credit").fill("150.00");
  await page.getByRole("button", { name: "Save and close" }).click();
  await expect(said(page)).toHaveText("This would break a balance check on Assets › Bank dated 02/01/2026.");
  await expect(page.getByLabel("Line 1 debit")).toHaveValue("150.00");
});

// From the bank (docs/parity/editing.md, *Editing one from the bank*), against Plaid's sandbox.

test("one from the bank: its date and bank line are greyed and say why; the rest changes, and it stays posted", async ({ page }, testInfo) => {
  const company = bankCompany("entry-edit");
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

  const window = await openWindow(page, bank.writer, "/app/register?account=Assets%3ABank%3AChecking", `${month}/${day}/${year}`);
  await window.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.getByLabel("Journal date")).toBeDisabled();
  await expect(page.getByText("The date and amount come from your bank.")).toBeVisible();
  await expect(page.getByLabel("Line 1 account")).toBeDisabled();
  await expect(page.getByLabel("Line 1 debit")).toBeDisabled();
  await expect(page.getByLabel("Line 1 credit")).toBeDisabled();
  await expect(page.getByRole("button", { name: "Delete line 1" })).toBeDisabled();
  await expect(page.getByLabel("Line 2 account")).toBeEnabled();

  await page.getByLabel("Payee").fill("Corner shop");
  await page.getByLabel("Line 2 description").fill("Supplies");
  await page.getByRole("button", { name: "Save and close" }).click();
  await expect(page.getByText("Changes saved", { exact: true })).toBeVisible();
  const journal = (await askBank(bank.writer, `{ journal(limit: 1000) { ${ENTRY_FIELDS} } }`)).journal as Entry[];
  const saved = journal.find((each) => each.payee === "Corner shop");
  expect(saved?.postings[0].bankLine).toBe(true);
  expect(saved?.links.some((link) => link.startsWith("plaid-"))).toBe(true);
  expect(keys(saved?.postings[1].metadata ?? [])).toEqual({ "ui-memo": "Supplies" });
});
