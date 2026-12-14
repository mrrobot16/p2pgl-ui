import { expect, type Locator, type Page } from "@playwright/test";

import { createCompanyOnNode, grantKey, seedCompanies, test, type TestCompany } from "@tests/e2e/companies";


// Reports on gl-node 0.6.0 (docs/parity/reports.md, step 13), on a company
// of its own with books over two years and a second currency: the trial
// balance per currency, the fiscal year with Retained Earnings, and
// Compare to's change columns.

async function ask(company: TestCompany, query: string, variables: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  const response = await fetch(`${company.nodeUrl}/ledgers/${company.ledgerName}/graphql`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Api-Key": company.key },
    body: JSON.stringify({ query, variables })
  });
  const body = (await response.json()) as { data?: Record<string, unknown>; errors?: unknown[] };
  if (body.errors) throw new Error(`gl-node refused: ${JSON.stringify(body.errors)}`);
  return body.data ?? {};
}

const usd = (number: string) => ({ number, currency: "USD" });

async function append(company: TestCompany, date: string, narration: string, postings: { account: string; amount: { number: string; currency: string } }[]): Promise<void> {
  await ask(company, "mutation($input: TransactionInput!) { appendTransaction(input: $input) { txid } }", { input: { date, narration, postings } });
}

/**
 * 2025: opening $1,000, a $100 sale, $40 of office costs. 2026: a $120
 * sale, $30 of office costs, and €50 into a euro account.
 */
async function twoYearCompany(): Promise<TestCompany> {
  const company = await createCompanyOnNode({ personName: "Ana Admin" });
  for (const [name, currencies] of [
    ["Assets:Bank", ["USD"]],
    ["Assets:Euro-Bank", ["EUR"]],
    ["Equity:Opening-Balances", ["USD", "EUR"]],
    ["Income:Sales", ["USD"]],
    ["Expenses:Office", ["USD"]]
  ] as const) {
    await ask(company, "mutation($name: String!, $currencies: [String!]) { openAccount(name: $name, date: \"2025-01-01\", currencies: $currencies) }", { name, currencies });
  }
  await append(company, "2025-01-02", "Opening", [{ account: "Assets:Bank", amount: usd("1000.00") }, { account: "Equity:Opening-Balances", amount: usd("-1000.00") }]);
  await append(company, "2025-06-01", "Sale", [{ account: "Assets:Bank", amount: usd("100.00") }, { account: "Income:Sales", amount: usd("-100.00") }]);
  await append(company, "2025-07-01", "Paper", [{ account: "Expenses:Office", amount: usd("40.00") }, { account: "Assets:Bank", amount: usd("-40.00") }]);
  await append(company, "2026-03-01", "Sale", [{ account: "Assets:Bank", amount: usd("120.00") }, { account: "Income:Sales", amount: usd("-120.00") }]);
  await append(company, "2026-04-01", "Paper", [{ account: "Expenses:Office", amount: usd("30.00") }, { account: "Assets:Bank", amount: usd("-30.00") }]);
  await append(company, "2026-05-01", "Euros", [
    { account: "Assets:Euro-Bank", amount: { number: "50.00", currency: "EUR" } },
    { account: "Equity:Opening-Balances", amount: { number: "-50.00", currency: "EUR" } }
  ]);
  return company;
}

/** A table row by the text in its first cell, its cells' text after it: a cell's lines (one per currency) sorted, joined by ` | `. */
async function rowCells(table: Locator, label: string): Promise<string[]> {
  const row = table.getByRole("row").filter({ has: table.page().getByRole("cell", { name: label, exact: true }) });
  await expect(row).toHaveCount(1);
  return (await row.getByRole("cell").allInnerTexts()).map((text) =>
    text
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line !== "")
      .sort()
      .join(" | ")
  );
}

async function openReport(page: Page, path: string): Promise<Locator> {
  await page.goto(path);
  const table = page.getByRole("table");
  await expect(table.getByRole("row").filter({ hasText: /^Total\b|^Net Income/ }).last()).toBeVisible();
  return table;
}

// In order, in one worker: one company for the file (a node has ports for 100).
test.describe.configure({ mode: "default" });

let company: TestCompany;

test.beforeAll(async () => {
  company = await twoYearCompany();
});

test("the trial balance names each figure's currency, one line each, and totals per currency", async ({ page }) => {
  await seedCompanies(page, [company]);
  const table = await openReport(page, "/app/reports/trial-balance?asOf=2026-12-31");
  expect(await rowCells(table, "Bank")).toEqual(["Bank", "$1,150.00", ""]);
  expect(await rowCells(table, "Euro Bank")).toEqual(["Euro Bank", "€50.00", ""]);
  expect(await rowCells(table, "Opening Balances")).toEqual(["Opening Balances", "", "$1,000.00 | €50.00"]);
  expect(await rowCells(table, "Total for Assets")).toEqual(["Total for Assets", "$1,150.00 | €50.00", "0.00"]);
  expect(await rowCells(table, "Total")).toEqual(["Total", "$1,220.00 | €50.00", "$1,220.00 | €50.00"]);
});

test("the fiscal year: set on Settings › Company, and the Balance Sheet splits Retained Earnings from Net Income", async ({ page }) => {
  await seedCompanies(page, [company]);
  // Without a start: one Net Income, every year's.
  let table = await openReport(page, "/app/reports/balance-sheet?reportPeriod=custom&from=2026-01-01&to=2026-12-31");
  expect(await rowCells(table, "Net Income")).toEqual(["Net Income", "$150.00"]);
  await expect(table.getByRole("cell", { name: "Retained Earnings", exact: true })).toHaveCount(0);

  await page.goto("/settings/company");
  const info = page.getByRole("region", { name: "Company info" });
  await expect(info).toContainText("None set");
  await page.getByRole("button", { name: "Edit fiscal year" }).click();
  const panel = page.getByRole("dialog", { name: "Fiscal year" });
  await expect(panel).toContainText("Once set, it can be changed but not removed.");
  await panel.getByLabel("Month").selectOption({ label: "February" });
  await expect(panel.getByLabel("Day").locator("option")).toHaveCount(28);
  await panel.getByLabel("Month").selectOption({ label: "January" });
  await panel.getByLabel("Day").selectOption("1");
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Fiscal year saved")).toBeVisible();
  await expect(info).toContainText("January 1");

  table = await openReport(page, "/app/reports/balance-sheet?reportPeriod=custom&from=2026-01-01&to=2026-12-31");
  expect(await rowCells(table, "Retained Earnings")).toEqual(["Retained Earnings", "$60.00"]);
  expect(await rowCells(table, "Net Income")).toEqual(["Net Income", "$90.00"]);
  expect(await rowCells(table, "Total for Equity")).toEqual(["Total for Equity", "$1,150.00 | €50.00"]);
  const cells = await table.getByRole("cell").allInnerTexts();
  expect(cells.indexOf("Retained Earnings")).toBeLessThan(cells.indexOf("Net Income"));

  // A read key sees the start, with no Edit.
  const reader = await page.context().newPage();
  await seedCompanies(reader, [await grantKey(company, "READ", "Rae Reader")]);
  await reader.goto("/settings/company");
  await expect(reader.getByRole("region", { name: "Company info" })).toContainText("January 1");
  await expect(reader.getByRole("button", { name: "Edit fiscal year" })).toHaveCount(0);
});

test("Compare to: Change ($) and Change (%) after the two columns, from one request", async ({ page }) => {
  await seedCompanies(page, [company]);
  const asked: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && (request.postData() ?? "").includes("incomeStatement")) asked.push(request.url());
  });
  let table = await openReport(page, "/app/reports/profit-loss?reportPeriod=custom&from=2026-01-01&to=2026-12-31&compareTo=previous_year");
  expect(await table.getByRole("columnheader").allInnerTexts()).toEqual(["Account", "January 1-December 31, 2026", "Previous Year", "Change ($)", "Change (%)"]);
  expect(await rowCells(table, "Sales")).toEqual(["Sales", "$120.00", "$100.00", "$20.00", "20.0%"]);
  expect(await rowCells(table, "Office")).toEqual(["Office", "$30.00", "$40.00", "-$10.00", "-25.0%"]);
  expect(await rowCells(table, "Net Income")).toEqual(["Net Income", "$90.00", "$60.00", "$30.00", "50.0%"]);
  expect(asked).toHaveLength(1);
  // The change cells aren't links into entries; the two columns are.
  await expect(table.getByRole("row").filter({ hasText: /^Sales/ }).getByRole("button")).toHaveCount(2);

  table = await openReport(page, "/app/reports/balance-sheet?reportPeriod=custom&from=2026-01-01&to=2026-12-31&compareTo=previous_year");
  // $1,060 at the end of 2025, $1,150 at the end of 2026: $90, 8.5%.
  expect(await rowCells(table, "Bank")).toEqual(["Bank", "$1,150.00", "$1,060.00", "$90.00", "8.5%"]);
  // Euros only in 2026: against nothing, 100%.
  expect(await rowCells(table, "Euro Bank")).toEqual(["Euro Bank", "€50.00", "", "€50.00", "100.0%"]);
});
