import { expect, type Locator, type Page } from "@playwright/test";

import { createCompanyOnNode, grantKey, seedCompanies, test, type TestCompany } from "@tests/e2e/companies";
import { LARGE_ENTRY_COUNT, seededCompany } from "@tests/e2e/seeded-books";

// The register (docs/parity/register.md): from the chart's View
// register, a bank's and a card's lines newest first with their running
// balance, dates, pages, a row's entry, an address naming no account.

async function ask(company: TestCompany, query: string, variables: Record<string, unknown> = {}): Promise<void> {
  const response = await fetch(`${company.nodeUrl}/ledgers/${company.ledgerName}/graphql`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Api-Key": company.key },
    body: JSON.stringify({ query, variables })
  });
  const body = (await response.json()) as { errors?: unknown[] };
  if (body.errors) throw new Error(`gl-node refused: ${JSON.stringify(body.errors)}`);
}

const usd = (number: string) => ({ number, currency: "USD" });

/**
 * A bank, a card and their other side: $1,000 opening; a $120 sale; $30 of
 * paper from the bank; a $40.25 card charge; a $20 card payment from the
 * bank; a split rent, flagged for review.
 */
async function companyWithBooks(): Promise<TestCompany> {
  const company = await createCompanyOnNode({ personName: "Ana Admin" });
  const open = (name: string, type: string) =>
    ask(company, "mutation($name: String!, $type: String!) { openAccount(name: $name, date: \"2026-01-01\", currencies: [\"USD\"], metadata: [{ key: \"ui-type\", value: $type }]) }", { name, type });
  await open("Assets:Bank:Checking", "bank");
  await open("Liabilities:Visa", "credit-card");
  await open("Equity:Opening-Balances", "equity");
  await open("Income:Sales", "income");
  await open("Expenses:Office", "expenses");
  await open("Expenses:Rent", "expenses");
  const append = (date: string, payee: string, narration: string, postings: { account: string; amount: { number: string; currency: string } }[], flag = "*") =>
    ask(company, "mutation($input: TransactionInput!) { appendTransaction(input: $input) { txid } }", { input: { date, flag, payee, narration, postings } });
  await append("2026-01-02", "Owner", "Opening", [{ account: "Assets:Bank:Checking", amount: usd("1000.00") }, { account: "Equity:Opening-Balances", amount: usd("-1000.00") }]);
  await append("2026-03-01", "Customer", "Sale", [{ account: "Assets:Bank:Checking", amount: usd("120.00") }, { account: "Income:Sales", amount: usd("-120.00") }]);
  await append("2026-04-01", "Shop", "Paper", [{ account: "Expenses:Office", amount: usd("30.00") }, { account: "Assets:Bank:Checking", amount: usd("-30.00") }]);
  await append("2026-04-10", "Cafe", "Lunch on the card", [{ account: "Expenses:Office", amount: usd("40.25") }, { account: "Liabilities:Visa", amount: usd("-40.25") }]);
  await append("2026-05-01", "Visa", "Card payment", [{ account: "Liabilities:Visa", amount: usd("20.00") }, { account: "Assets:Bank:Checking", amount: usd("-20.00") }]);
  await append(
    "2026-06-01",
    "Landlord",
    "Rent and supplies",
    [
      { account: "Expenses:Rent", amount: usd("500.00") },
      { account: "Expenses:Office", amount: usd("10.00") },
      { account: "Assets:Bank:Checking", amount: usd("-510.00") }
    ],
    "!"
  );
  return company;
}

async function rowTexts(table: Locator): Promise<string[][]> {
  return Promise.all((await table.locator("tbody tr").all()).map(async (row) => (await row.getByRole("cell").allInnerTexts()).map((text) => text.trim().replaceAll("\n", " "))));
}

async function waitForRows(page: Page): Promise<Locator> {
  const table = page.getByRole("table");
  // A row first (the loading ones count), then no loading row: before the table draws, there is none either.
  await expect(table.locator("tbody tr").first()).toBeVisible();
  await expect(table.getByRole("status", { name: "Loading the register" })).toHaveCount(0);
  return table;
}

let company: TestCompany;

test.beforeAll(async () => {
  company = await companyWithBooks();
});

test("View register on the chart opens a bank's register: its lines newest first, with the balance after each", async ({ page }) => {
  await seedCompanies(page, [company]);
  await page.goto("/app/chart-of-accounts");
  await page.getByRole("link", { name: "View register, Checking" }).click();
  await expect(page).toHaveURL(/\/app\/register\?account=Assets%3ABank%3AChecking$/);
  await expect(page.getByRole("heading", { level: 1, name: "Bank Register" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toContainText("Accounting/Chart of accounts/Bank Register< Back To Banking");
  await expect(page.getByRole("group", { name: "Ending Balance" })).toContainText("$560.00");

  const table = await waitForRows(page);
  // This key may delete, so each row starts with a checkbox's cell (docs/parity/editing.md, part 4).
  expect(await table.locator("thead th").allInnerTexts()).toEqual(["", "DATE", "REF NO.", "PAYEE", "MEMO", "PAYMENT", "DEPOSIT", "BALANCE", "", "", "Type", "Account", ""]);
  expect(await rowTexts(table)).toEqual([
    ["", "06/01/2026Needs review", "", "Landlord -Split-", "Rent and supplies", "$510.00", "", "$560.00"],
    ["", "05/01/2026", "", "Visa Liabilities › Visa", "Card payment", "$20.00", "", "$1,070.00"],
    ["", "04/01/2026", "", "Shop Expenses › Office", "Paper", "$30.00", "", "$1,090.00"],
    ["", "03/01/2026", "", "Customer Income › Sales", "Sale", "", "$120.00", "$1,120.00"],
    ["", "01/02/2026", "", "Owner Equity › Opening Balances", "Opening", "", "$1,000.00", "$1,000.00"]
  ]);
  // The old app's pager, with gl-node's count of the lines.
  await expect(page.getByRole("navigation", { name: "Pages" })).toHaveText(/^Go to:\s*1\s*of 1.*1-5 of 5/);
  await expect(page.getByRole("button", { name: "Next", exact: true })).toBeDisabled();

  // A row opens in place for a key that can edit (docs/parity/editing.md, part 3; a read key's opens its window).
  await table.getByRole("button", { name: "03/01/2026: open this transaction" }).click();
  await expect(table.getByLabel("Memo", { exact: true })).toHaveValue("Sale");
});

test("a credit card's register: Charge and Payment, what's owed shown positive; the dates narrow it", async ({ page }) => {
  await seedCompanies(page, [company]);
  await page.goto("/app/register?account=Liabilities%3AVisa");
  await expect(page.getByRole("heading", { level: 1, name: "Credit Card Register" })).toBeVisible();
  const table = await waitForRows(page);
  expect((await table.locator("thead tr").first().locator("th").allInnerTexts()).slice(5, 7)).toEqual(["CHARGE", "PAYMENT"]);
  expect(await rowTexts(table)).toEqual([
    ["", "05/01/2026", "", "Visa Assets › Bank › Checking", "Card payment", "", "$20.00", "$20.25"],
    ["", "04/10/2026", "", "Cafe Expenses › Office", "Lunch on the card", "$40.25", "", "$40.25"]
  ]);

  await page.getByLabel("Dates").selectOption("custom");
  await page.getByLabel("From", { exact: true }).fill("2026-04-01");
  await page.getByLabel("To", { exact: true }).fill("2026-04-30");
  await expect.poll(async () => (await rowTexts(table)).length).toBe(1);
  // The balance after a row counts everything before it, whatever the dates.
  expect((await rowTexts(table))[0].at(-1)).toBe("$40.25");
  await expect(page.getByRole("group", { name: "Ending Balance" })).toContainText("$20.25");
  await page.getByLabel("From", { exact: true }).fill("2025-01-01");
  await page.getByLabel("To", { exact: true }).fill("2025-12-31");
  await expect(table.getByText("No transactions in these dates.")).toBeVisible();
});

test("100 rows a page, newest first; the old app's pager with gl-node's count, Last in one request", { tag: "@large-books" }, async ({ page }) => {
  await seedCompanies(page, [seededCompany("large")]);
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/ledgers/") && request.method() === "POST") requests.push(request.postData() ?? "");
  });
  await page.goto("/app/register?account=Assets%3ABank%3AChecking");
  const table = await waitForRows(page);
  await expect(table.locator("tbody tr")).toHaveCount(100);
  const pages = page.getByRole("navigation", { name: "Pages" });
  await expect(pages).toContainText(/1-100 of [\d,]+/);
  const lines = Number((await pages.innerText()).match(/1-100 of ([\d,]+)/)?.[1].replaceAll(",", ""));
  // Checking holds the opening balance and part of the large company's entries.
  expect(lines).toBeGreaterThan(1000);
  expect(lines).toBeLessThanOrEqual(LARGE_ENTRY_COUNT + 1);
  const pageCount = Math.ceil(lines / 100);
  // The pager's parts are spans side by side, so their text runs together.
  await expect(pages).toContainText(new RegExp(`Go to:\\s*1\\s*of ${pageCount}`));
  await expect(page.getByRole("button", { name: "Previous", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "First", exact: true })).toBeDisabled();

  const firstOfPageOne = (await rowTexts(table))[0];
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(pages).toContainText(`101-200 of ${lines.toLocaleString("en-US")}`);
  await expect.poll(async () => (await rowTexts(table))[0]).not.toEqual(firstOfPageOne);

  const before = requests.length;
  await page.getByRole("button", { name: "Last", exact: true }).click();
  await expect(pages).toContainText(new RegExp(`Go to:\\s*${pageCount}\\s*of ${pageCount}`));
  await expect(page.getByRole("button", { name: "Next", exact: true })).toBeDisabled();
  await expect.poll(async () => (await rowTexts(table)).at(-1)?.[3]).toBe("Opening balance");
  expect(requests.length - before).toBe(1);
  await page.getByRole("button", { name: "First", exact: true }).click();
  await expect(pages).toContainText(`1-100 of ${lines.toLocaleString("en-US")}`);
});

test("an address naming no register asks for an account; a read key sees registers too", async ({ page }) => {
  const reader = await grantKey(company, "READ", "Rae Reader");
  await seedCompanies(page, [reader]);
  for (const address of ["/app/register", "/app/register?account=Expenses%3AOffice", "/app/register?account=Assets%3ANothing"]) {
    await page.goto(address);
    await expect(page.getByText("Choose an account to see its register.")).toBeVisible();
  }
  const selector = page.getByRole("combobox", { name: "Account" });
  await selector.click();
  await selector.fill("Visa");
  await page.getByRole("option", { name: "Liabilities › Visa", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Credit Card Register" })).toBeVisible();
  // Entering transactions takes a write key.
  await waitForRows(page);
  await expect(page.getByRole("button", { name: "Add expense" })).toHaveCount(0);

  await page.goto("/app/chart-of-accounts");
  await expect(page.getByRole("link", { name: "View register, Checking" })).toBeVisible();
  await expect(page.getByRole("link", { name: "View register, Office" })).toHaveCount(0);
});
