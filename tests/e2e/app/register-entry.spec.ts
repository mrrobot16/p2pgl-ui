import { expect, test, type Locator, type Page } from "@playwright/test";

import { askBank, bankCompany, connectSandboxBank, mapSandboxAccount, type BankTestCompany } from "@tests/e2e/bank-companies";
import { createCompanyOnNode, seedCompanies, type TestCompany } from "@tests/e2e/companies";

// Entering transactions in the register's own row (docs/parity/register.md,
// *Entering transactions*), each test with books of its own.

type Booked = { date: string; payee: string | null; narration: string | null; metadata: { key: string; value: string }[]; postings: { account: string; amount: { number: string }; metadata: { key: string; value: string }[] }[] };

async function books(): Promise<TestCompany> {
  const company = await createCompanyOnNode({ personName: "Ana Admin" });
  for (const [name, type, date] of [
    ["Assets:Bank:Checking", "bank", "2026-01-01"],
    ["Assets:Bank:Savings", "bank", "2026-01-01"],
    ["Assets:Prepaid", "other-current-asset", "2026-01-01"],
    ["Liabilities:Visa", "credit-card", "2026-01-01"],
    ["Equity:Owner", "equity", "2026-01-01"],
    ["Income:Sales", "income", "2026-01-01"],
    ["Expenses:Office", "expenses", "2026-01-01"],
    ["Expenses:Meals", "expenses", "2026-01-01"],
    ["Expenses:Late", "expenses", "2026-06-01"]
  ])
    await askBank(company, 'mutation($name: String!, $type: String!, $date: Date!) { openAccount(name: $name, date: $date, currencies: ["USD"], metadata: [{ key: "ui-type", value: $type }]) }', { name, type, date });
  return company;
}

async function booked(company: TestCompany): Promise<Booked[]> {
  return (await askBank(company, "{ journal(limit: 100) { date payee narration metadata { key value } postings { account amount { number } metadata { key value } } } }")).journal as Booked[];
}

async function openRegister(page: Page, company: TestCompany, account: string): Promise<Locator> {
  await seedCompanies(page, [company]);
  await page.goto(`/app/register?account=${encodeURIComponent(account)}`);
  const table = page.getByRole("table").first();
  await expect(page.getByText("No transactions in this register.")).toBeVisible();
  return table;
}

async function add(page: Page, type: string): Promise<void> {
  await page.getByRole("button", { name: "More transaction types" }).click();
  await page.getByRole("menuitem", { name: type, exact: true }).click();
}

async function choose(table: Locator, label: string, account: string): Promise<void> {
  const field = table.getByRole("combobox", { name: label, exact: true });
  await field.click();
  await field.fill(account);
  await table.getByRole("option", { name: new RegExp(`^${account}`) }).first().click();
}

const key = (entry: Booked, name: string) => entry.metadata.find((each) => each.key === name)?.value;

test("checks typed one after another: the number goes up, a payee brings its account back; a deposit, a transfer", async ({ page }) => {
  const company = await books();
  const table = await openRegister(page, company, "Assets:Bank:Checking");
  await page.getByRole("button", { name: "More transaction types" }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["Check", "Deposit", "Expense", "Transfer", "Journal entry"]);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Add check" }).click();
  await expect(table.getByLabel("Date", { exact: true })).toBeFocused();
  await expect(table.getByLabel("Deposit", { exact: true })).toBeDisabled();

  const save = table.getByRole("button", { name: "Save", exact: true });
  await save.click();
  await expect(table.getByRole("alert")).toHaveText("Select an account.");
  await table.getByLabel("Date", { exact: true }).fill("2026-03-02");
  await table.getByLabel("Ref No.", { exact: true }).fill("1041");
  await table.getByRole("combobox", { name: "Payee" }).fill("Staples");
  await choose(table, "Account", "Office");
  await table.getByLabel("Memo", { exact: true }).fill("Printer ink");
  await save.click();
  await expect(table.getByRole("alert")).toHaveText("Enter an amount.");
  await table.getByLabel("Payment", { exact: true }).fill("80");
  await save.click();
  await expect(page.getByText("Check saved")).toBeVisible();

  // A new row: the same date, the next number, the rest blank; the payee's account comes back.
  await expect(table.getByLabel("Date", { exact: true })).toBeFocused();
  await expect(table.getByLabel("Date", { exact: true })).toHaveValue("2026-03-02");
  await expect(table.getByLabel("Ref No.", { exact: true })).toHaveValue("1042");
  await expect(table.getByLabel("Payment", { exact: true })).toHaveValue("");
  await expect(table.getByRole("row", { name: /1041 Check Staples Expenses › Office Printer ink \$80\.00/ })).toBeVisible();
  const payee = table.getByRole("combobox", { name: "Payee" });
  await payee.click();
  await table.getByRole("option", { name: "Staples" }).click();
  await expect(table.getByRole("combobox", { name: "Account" })).toHaveValue("Office");
  await table.getByLabel("Payment", { exact: true }).fill("5.5");
  await save.click();
  await expect(table.getByLabel("Ref No.", { exact: true })).toHaveValue("1043");

  // Another type in the same row: a deposit has no number and takes the other column.
  await add(page, "Deposit");
  await expect(table.getByLabel("Ref No.", { exact: true })).toHaveValue("");
  await expect(table.getByLabel("Payment", { exact: true })).toBeDisabled();
  await choose(table, "Account", "Sales");
  await table.getByLabel("Deposit", { exact: true }).fill("1,000.00");
  await save.click();
  await expect(page.getByText("Deposit saved")).toBeVisible();

  // A transfer: balance sheet accounts only, either column, no split.
  await add(page, "Transfer");
  await table.getByRole("combobox", { name: "Account" }).click();
  await expect(table.getByRole("option", { name: /^Visa/ })).toBeVisible();
  await expect(table.getByRole("option", { name: /^Office/ })).toHaveCount(0);
  await expect(table.getByRole("button", { name: "Split into multiple accounts" })).toHaveCount(0);
  await table.getByRole("option", { name: /^Bank › Savings/ }).click();
  await table.getByLabel("Deposit", { exact: true }).fill("9");
  await table.getByLabel("Payment", { exact: true }).fill("200");
  await expect(table.getByLabel("Deposit", { exact: true })).toHaveValue("");
  await save.click();
  await expect(page.getByText("Transfer saved")).toBeVisible();
  await expect(page.getByRole("group", { name: "Ending Balance" })).toContainText("$714.50");

  const entries = await booked(company);
  expect(entries.map((entry) => key(entry, "ui-type")).sort()).toEqual(["check", "check", "deposit", "transfer"]);
  expect(new Set(entries.map((entry) => key(entry, "ui-id"))).size).toBe(4);
  const transfer = entries.find((entry) => key(entry, "ui-type") === "transfer");
  expect(transfer?.postings.map((posting) => [posting.account, posting.amount.number])).toEqual([["Assets:Bank:Checking", "-200.00"], ["Assets:Bank:Savings", "200.00"]]);

  // Nothing typed: Escape closes it. Something typed: it asks.
  await page.keyboard.press("Escape");
  await expect(save).toHaveCount(0);
  await page.getByRole("button", { name: "Add transfer" }).click();
  await table.getByLabel("Memo", { exact: true }).fill("x");
  await table.getByRole("button", { name: "Cancel" }).click();
  const question = page.getByRole("dialog", { name: "Discard this transaction?" });
  await expect(question).toContainText("What you typed won't be kept.");
  await question.getByRole("button", { name: "Keep editing" }).click();
  await expect(table.getByLabel("Memo", { exact: true })).toHaveValue("x");
  await page.keyboard.press("Escape");
  await question.getByRole("button", { name: "Discard" }).click();
  await expect(save).toHaveCount(0);

  // Journal entry leaves the register: a typed row asks first.
  await page.getByRole("button", { name: "Add transfer" }).click();
  await table.getByLabel("Memo", { exact: true }).fill("y");
  await add(page, "Journal entry");
  await question.getByRole("button", { name: "Keep editing" }).click();
  await expect(table.getByLabel("Memo", { exact: true })).toHaveValue("y");
  await add(page, "Journal entry");
  await question.getByRole("button", { name: "Discard" }).click();
  await expect(page).toHaveURL(/\/app\/journal$/);

  // Quick-add, at the top right (docs/parity/bank-transactions.md): the row in place; a typed one asks first.
  await page.goBack();
  const quickAdd = async (type: string) => {
    await page.getByRole("button", { name: "More quick-add options" }).click();
    await page.getByRole("menuitem", { name: type, exact: true }).click();
  };
  await page.getByRole("button", { name: "More quick-add options" }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["+ Deposit", "+ Check", "+ Transfer", "+ Journal"]);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "+ Expense", exact: true }).click();
  const memo = table.getByLabel("Memo", { exact: true });
  await memo.fill("typed");
  await quickAdd("+ Deposit");
  await question.getByRole("button", { name: "Keep editing" }).click();
  await expect(memo).toHaveValue("typed");
  await expect(table.getByLabel("Payment", { exact: true })).toBeEnabled();
  await quickAdd("+ Deposit");
  await question.getByRole("button", { name: "Discard" }).click();
  await expect(memo).toHaveValue("");
  await expect(table.getByLabel("Payment", { exact: true })).toBeDisabled();
  // Nothing typed: straight to the form, and closing it comes back.
  await quickAdd("+ Journal");
  await expect(page).toHaveURL(/\/app\/journal$/);
  await page.getByRole("button", { name: "Close form" }).click();
  await expect(page).toHaveURL(/\/app\/register\?account=Assets%3ABank%3AChecking$/);
});

test("a card's expense split over accounts, one opened earlier and one new; an other current asset's expense; other accounts offer a transfer", async ({ page }) => {
  const company = await books();
  const table = await openRegister(page, company, "Liabilities:Visa");
  await page.getByRole("button", { name: "Add expense" }).click();
  await table.getByLabel("Date", { exact: true }).fill("2026-03-02");
  await table.getByRole("button", { name: "Split into multiple accounts" }).click();
  // Until there's an amount to split, nothing is filled in.
  await table.getByLabel("Amount, line 1").fill("1");
  await table.getByLabel("Charge", { exact: true }).fill("120");
  await expect(table.getByLabel("Amount, line 2")).toHaveValue("");
  await choose(table, "Category, line 1", "Late");
  await table.getByLabel("Description, line 1").fill("Printer ink");
  await table.getByLabel("Amount, line 1").fill("80");
  await table.getByLabel("Amount, line 2").click();
  await expect(table.getByLabel("Amount, line 2")).toHaveValue("40.00");
  await page.keyboard.type("30");
  await table.getByRole("combobox", { name: "Category, line 2" }).fill("Parking");
  await table.getByRole("button", { name: '+ Add new "Parking"' }).click();
  const panel = page.getByRole("dialog", { name: "New account" });
  await panel.getByRole("button", { name: "Save", exact: true }).click();
  await expect(table.getByRole("combobox", { name: "Category, line 2" })).toHaveValue("Parking");

  const save = table.getByRole("button", { name: "Save", exact: true });
  await save.click();
  await expect(table.getByRole("alert")).toHaveText("The lines must add up to $120.00.");
  await table.getByLabel("Amount, line 2").fill("40");
  await save.click();
  const dialog = page.getByRole("dialog", { name: "Open Late earlier?" });
  await expect(dialog).toContainText("Late opens on 06/01/2026, after this transaction (03/02/2026).");
  await dialog.getByRole("button", { name: "Open from 03/02/2026" }).click();
  await expect(page.getByText("Expense saved")).toBeVisible();
  const [entry] = await booked(company);
  expect(entry.postings.map((posting) => [posting.account, posting.amount.number])).toEqual([["Liabilities:Visa", "-120.00"], ["Expenses:Late", "80.00"], ["Expenses:Parking", "40.00"]]);
  expect(entry.postings[1].metadata).toContainEqual({ key: "ui-memo", value: "Printer ink" });
  await expect(table.getByRole("row", { name: /Expense -Split- \$120\.00/ })).toBeVisible();

  // An other current asset takes an expense, which lowers it; no check or deposit.
  await page.goto("/app/register?account=Assets%3APrepaid");
  await page.getByRole("button", { name: "More transaction types" }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["Expense", "Transfer", "Journal entry"]);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "More quick-add options" }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["+ Transfer", "+ Journal"]);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(table.getByLabel("Deposit", { exact: true })).toBeDisabled();
  await table.getByLabel("Date", { exact: true }).fill("2026-03-31");
  await table.getByRole("combobox", { name: "Payee" }).fill("Acme Insurance");
  await choose(table, "Account", "Office");
  await table.getByLabel("Memo", { exact: true }).fill("March's share");
  await table.getByLabel("Payment", { exact: true }).fill("50");
  await table.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Expense saved")).toBeVisible();
  const prepaid = (await booked(company)).filter((entry) => entry.postings.some((posting) => posting.account === "Assets:Prepaid"));
  expect(prepaid.map((entry) => [entry.payee, key(entry, "ui-type"), entry.postings.map((posting) => [posting.account, posting.amount.number])])).toEqual([
    ["Acme Insurance", "expense", [["Assets:Prepaid", "-50.00"], ["Expenses:Office", "50.00"]]]
  ]);

  await page.goto("/app/register?account=Equity%3AOwner");
  await expect(page.getByRole("button", { name: "Add transfer" })).toBeVisible();
  await expect(page.getByRole("button", { name: "+ Transfer", exact: true })).toBeVisible();
  await page.goto("/app/register?account=Liabilities%3AVisa");
  await page.getByRole("button", { name: "More quick-add options" }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["+ CC credit", "+ Transfer", "+ Journal"]);
});

test("a save whose answer is lost is sent again with the same ui-id: the books get it once", async ({ page }) => {
  const company = await books();
  const table = await openRegister(page, company, "Assets:Bank:Checking");
  await page.getByRole("button", { name: "Add check" }).click();
  await choose(table, "Account", "Office");
  await table.getByLabel("Payment", { exact: true }).fill("12");
  let lost = false;
  await page.route(`${company.nodeUrl}/**`, async (route) => {
    if (lost || !(route.request().postData() ?? "").includes("appendTransaction")) return route.fallback();
    lost = true;
    await route.fetch();
    await route.abort();
  });
  const save = table.getByRole("button", { name: "Save", exact: true });
  await save.click();
  await expect(table.getByRole("alert")).toBeVisible();
  await expect(table.getByLabel("Payment", { exact: true })).toHaveValue("12");
  await save.click();
  await expect(page.getByText("It had reached the books before the connection dropped; it's there once.")).toBeVisible();
  expect(await booked(company)).toHaveLength(1);
});

test("an account a connected bank imports to says so; another doesn't", async ({ page }) => {
  const found = bankCompany("register-entry");
  test.skip(found === null, "Plaid's sandbox credentials aren't in .env (E2E_PLAID_CLIENT_ID, E2E_PLAID_SECRET)");
  const company = found as BankTestCompany;
  await mapSandboxAccount(company, await connectSandboxBank(company), "Plaid Checking", "Assets:Bank:Checking");
  const table = await openRegister(page, company.writer, "Assets:Bank:Checking");
  const note = table.getByText("This account imports from your bank. When the bank brings this transaction in, exclude it there so it isn't counted twice.");
  await page.getByRole("button", { name: "Add check" }).click();
  await expect(note).toBeVisible();
  await page.goto("/app/register?account=Assets%3ABank%3ASavings");
  await page.getByRole("button", { name: "Add check" }).click();
  await expect(table.getByRole("button", { name: "Save", exact: true })).toBeEnabled();
  await expect(note).toHaveCount(0);

  // Quick-add on Bank Transactions: the selected account's register, the row started; saved, and back.
  await page.goto("/app/banking?account=Assets%3ABank%3AChecking");
  await page.getByRole("button", { name: "+ Expense", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/register\?account=Assets%3ABank%3AChecking$/);
  await expect(note).toBeVisible();
  await choose(table, "Account", "Office");
  await table.getByLabel("Payment", { exact: true }).fill("12");
  await table.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Expense saved")).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/app\/banking\?account=Assets%3ABank%3AChecking$/);

  // A read key enters nothing.
  const reading = await page.context().newPage();
  await openRegister(reading, company.reader, "Assets:Bank:Savings");
  await expect(reading.getByRole("button", { name: /^\+ / })).toHaveCount(0);
  await reading.goto("/app/banking");
  await expect(reading.getByText("Plaid Checking").first()).toBeVisible();
  await expect(reading.getByRole("button", { name: /^\+ / })).toHaveCount(0);
});
