import { expect, type Locator, type Page } from "@playwright/test";

import { createCompanyOnNode, seedCompanies, test, type TestCompany } from "@tests/e2e/companies";


// QuickBooks' sections in the reports (docs/parity/report-sections.md), on
// a company with every account type, its figures worked by hand.

async function ask(company: TestCompany, query: string, variables: Record<string, unknown>): Promise<void> {
  const response = await fetch(`${company.nodeUrl}/ledgers/${company.ledgerName}/graphql`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Api-Key": company.key },
    body: JSON.stringify({ query, variables })
  });
  const body = (await response.json()) as { errors?: unknown[] };
  if (body.errors) throw new Error(`gl-node refused: ${JSON.stringify(body.errors)}`);
}

const ACCOUNTS: readonly (readonly [name: string, type: string | null])[] = [
  ["Assets:Checking", "bank"],
  ["Assets:Receivable", "accounts-receivable"],
  // One parent, two groups.
  ["Assets:Shop:Inventory", "other-current-asset"],
  ["Assets:Shop:Deposit", "other-asset"],
  // The Van goes by its parent's type.
  ["Assets:Vehicles", "fixed-asset"],
  ["Assets:Vehicles:Van", null],
  ["Assets:Suspense", null],
  ["Liabilities:Bills", "accounts-payable"],
  ["Liabilities:Visa", "credit-card"],
  ["Liabilities:Taxes", "other-current-liability"],
  ["Liabilities:Loan", "long-term-liability"],
  // A type that doesn't fit a liability counts as none.
  ["Liabilities:Odd", "bank"],
  ["Equity:Owner", "equity"],
  ["Income:Sales", "income"],
  ["Income:Interest", "other-income"],
  ["Expenses:Materials", "cost-of-goods-sold"],
  ["Expenses:Office", "expenses"],
  ["Expenses:Office:Rent", null],
  ["Expenses:Office:Fines", "other-expense"],
  ["Expenses:Travel", null]
];

const ENTRIES: readonly (readonly [date: string, narration: string, postings: Record<string, string>])[] = [
  ["2025-12-15", "Owner", { "Assets:Checking": "5000", "Equity:Owner": "-5000" }],
  ["2026-01-10", "Invoice 12", { "Assets:Receivable": "800", "Income:Sales": "-800" }],
  ["2026-01-20", "Cash sales", { "Assets:Checking": "1200", "Income:Sales": "-1200" }],
  ["2026-01-25", "Interest", { "Assets:Checking": "15", "Income:Interest": "-15" }],
  ["2026-02-02", "Stock", { "Assets:Shop:Inventory": "400", "Liabilities:Bills": "-400" }],
  ["2026-02-05", "Stock used", { "Expenses:Materials": "250", "Assets:Shop:Inventory": "-250" }],
  ["2026-02-10", "Van", { "Assets:Vehicles:Van": "2000", "Assets:Checking": "-1000", "Liabilities:Loan": "-1000" }],
  ["2026-02-12", "Shop deposit", { "Assets:Shop:Deposit": "300", "Assets:Checking": "-300" }],
  ["2026-02-15", "Rent", { "Expenses:Office:Rent": "500", "Assets:Checking": "-500" }],
  ["2026-02-20", "Late fee", { "Expenses:Office:Fines": "60", "Liabilities:Visa": "-60" }],
  ["2026-02-25", "Train", { "Expenses:Travel": "90", "Liabilities:Taxes": "-90" }],
  ["2026-03-01", "To sort out", { "Assets:Suspense": "25", "Liabilities:Odd": "-25" }]
];

const YEAR = "reportPeriod=custom&from=2026-01-01&to=2026-12-31";

// In order, in one worker: one company for the file (a node has ports for 100).
test.describe.configure({ mode: "default" });

let company: TestCompany;

test.beforeAll(async () => {
  company = await createCompanyOnNode({ personName: "Ana Admin" });
  for (const [name, type] of ACCOUNTS) {
    await ask(company, 'mutation($name: String!, $metadata: [MetadataInput!]) { openAccount(name: $name, date: "2025-01-01", metadata: $metadata) }', { name, metadata: type ? [{ key: "ui-type", value: type }] : [] });
  }
  for (const [date, narration, postings] of ENTRIES) {
    await ask(company, "mutation($input: TransactionInput!) { appendTransaction(input: $input) { txid } }", {
      input: { date, narration, postings: Object.entries(postings).map(([account, number]) => ({ account, amount: { number, currency: "USD" } })) }
    });
  }
});

/** The table's rows as text, a cell each. */
async function rows(table: Locator): Promise<string[][]> {
  return table.locator("tr").evaluateAll((found) => found.map((row) => [...row.querySelectorAll<HTMLElement>("th, td")].map((cell) => cell.innerText.trim())));
}

async function rowCells(table: Locator, label: string): Promise<string[]> {
  const found = (await rows(table)).filter((cells) => cells[0] === label);
  expect(found, label).toHaveLength(1);
  return found[0].slice(1);
}

async function openReport(page: Page, report: string, query: string, lastRow: string): Promise<Locator> {
  await page.goto(`/app/reports/${report}?${query}`);
  const table = page.getByRole("table");
  await expect(table.getByRole("cell", { name: lastRow, exact: true })).toBeVisible();
  return table;
}

function countRequests(page: Page): string[] {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/ledgers/") && request.method() === "POST") requests.push(request.postData() ?? "");
  });
  return requests;
}

const LAST_BALANCE_ROW = "Total for Liabilities and Equity";

test("the Balance Sheet in QuickBooks' groups, every figure as worked by hand, from one request", async ({ page }) => {
  await seedCompanies(page, [company]);
  const requests = countRequests(page);
  const table = await openReport(page, "balance-sheet", YEAR, LAST_BALANCE_ROW);
  expect(requests).toHaveLength(1);
  expect(await rows(table)).toEqual([
    ["Account", "Total"],
    ["Assets", ""],
    ["Current Assets", ""],
    ["Bank Accounts", ""],
    ["Checking", "$4,415.00"],
    ["Total for Bank Accounts", "$4,415.00"],
    ["Accounts Receivable", ""],
    ["Receivable", "$800.00"],
    ["Total for Accounts Receivable", "$800.00"],
    ["Other Current Assets", ""],
    ["Shop", ""],
    ["Inventory", "$150.00"],
    ["Total for Shop", "$150.00"],
    ["Total for Other Current Assets", "$150.00"],
    ["Total for Current Assets", "$5,365.00"],
    ["Fixed Assets", ""],
    ["Vehicles", ""],
    ["Van", "$2,000.00"],
    ["Total for Vehicles", "$2,000.00"],
    ["Total for Fixed Assets", "$2,000.00"],
    ["Other Assets", ""],
    ["Shop", ""],
    ["Deposit", "$300.00"],
    ["Total for Shop", "$300.00"],
    ["Total for Other Assets", "$300.00"],
    ["Suspense", "$25.00"],
    ["Total for Assets", "$7,690.00"],
    ["Liabilities and Equity", ""],
    ["Liabilities", ""],
    ["Current Liabilities", ""],
    ["Accounts Payable", ""],
    ["Bills", "$400.00"],
    ["Total for Accounts Payable", "$400.00"],
    ["Credit Cards", ""],
    ["Visa", "$60.00"],
    ["Total for Credit Cards", "$60.00"],
    ["Other Current Liabilities", ""],
    ["Taxes", "$90.00"],
    ["Total for Other Current Liabilities", "$90.00"],
    ["Total for Current Liabilities", "$550.00"],
    ["Long Term Liabilities", ""],
    ["Loan", "$1,000.00"],
    ["Total for Long Term Liabilities", "$1,000.00"],
    ["Odd", "$25.00"],
    ["Total for Liabilities", "$1,575.00"],
    ["Equity", ""],
    ["Owner", "$5,000.00"],
    ["Net Income", "$1,115.00"],
    ["Total for Equity", "$6,115.00"],
    [LAST_BALANCE_ROW, "$7,690.00"]
  ]);
});

test("groups collapse with their total on the heading, and a name in two groups in each one separately", async ({ page }) => {
  await seedCompanies(page, [company]);
  const table = await openReport(page, "balance-sheet", YEAR, LAST_BALANCE_ROW);
  const shops = table.getByRole("button", { name: "Shop", exact: true });
  await shops.first().click();
  await expect(shops.first()).toHaveAttribute("aria-expanded", "false");
  await expect(shops.last()).toHaveAttribute("aria-expanded", "true");
  await expect(table.getByRole("cell", { name: "Inventory", exact: true })).toHaveCount(0);
  await expect(table.getByRole("cell", { name: "Deposit", exact: true })).toBeVisible();

  await table.getByRole("button", { name: "Current Assets", exact: true }).click();
  expect((await rows(table)).slice(1, 4)).toEqual([["Assets", ""], ["Current Assets", "$5,365.00"], ["Fixed Assets", ""]]);

  await page.getByRole("button", { name: "Collapse all" }).click();
  expect(await rows(table)).toEqual([["Account", "Total"], ["Assets", "$7,690.00"], ["Liabilities and Equity", "$7,690.00"]]);
  // Collapse all reached the groups and the parents inside them.
  await table.getByRole("button", { name: "Assets", exact: true }).click();
  expect((await rows(table)).slice(1, 7)).toEqual([["Assets", ""], ["Current Assets", "$5,365.00"], ["Fixed Assets", "$2,000.00"], ["Other Assets", "$300.00"], ["Suspense", "$25.00"], ["Total for Assets", "$7,690.00"]]);
  await table.getByRole("button", { name: "Other Assets", exact: true }).click();
  expect(await rowCells(table, "Shop")).toEqual(["$300.00"]);

  // The Statement of Cash Flows has Shop in two sections too.
  await openReport(page, "cash-flows", YEAR, "Cash at end of period");
  await shops.first().click();
  await expect(shops.first()).toHaveAttribute("aria-expanded", "false");
  await expect(shops.last()).toHaveAttribute("aria-expanded", "true");
});

test("the Balance Sheet's months and comparison total each group per column; a group not there yet is blank", async ({ page }) => {
  await seedCompanies(page, [company]);
  const table = await openReport(page, "balance-sheet", "reportPeriod=custom&from=2026-01-01&to=2026-03-31&displayColumnsBy=months", LAST_BALANCE_ROW);
  expect(await rowCells(table, "Total for Current Assets")).toEqual(["$7,015.00", "$5,365.00", "$5,365.00"]);
  expect((await rowCells(table, "Total for Fixed Assets")).slice(1)).toEqual(["$2,000.00", "$2,000.00"]);
  expect((await rowCells(table, "Total for Fixed Assets"))[0]).toMatch(/^\$?0\.00$/);

  await openReport(page, "balance-sheet", `${YEAR}&compareTo=previous_year`, LAST_BALANCE_ROW);
  expect(await rowCells(table, "Total for Bank Accounts")).toEqual(["$4,415.00", "$5,000.00", "-$585.00", "-11.7%"]);
  expect(await rowCells(table, "Total for Current Assets")).toEqual(["$5,365.00", "$5,000.00", "$365.00", "7.3%"]);

  // Before 2026 only the bank account and the owner's money: no other group.
  await openReport(page, "balance-sheet", "reportPeriod=custom&from=2025-01-01&to=2025-12-31", LAST_BALANCE_ROW);
  expect((await rows(table)).map(([label]) => label)).toEqual(["Account", "Assets", "Current Assets", "Bank Accounts", "Checking", "Total for Bank Accounts", "Total for Current Assets", "Total for Assets", "Liabilities and Equity", "Liabilities", "Total for Liabilities", "Equity", "Owner", "Net Income", "Total for Equity", LAST_BALANCE_ROW]);
});

test("a figure opens the entries of its group; one with no type, all of its section", async ({ page }) => {
  await seedCompanies(page, [company]);
  const table = await openReport(page, "balance-sheet", YEAR, LAST_BALANCE_ROW);
  await table.getByRole("button", { name: "$300.00: entries for Deposit" }).click();
  await expect(page.getByRole("region", { name: "Assets › Shop › Deposit" }).getByRole("row").filter({ hasText: "Shop deposit" })).toBeVisible();
  await expect(page.getByText("Total Other Assets")).toBeVisible();
  await expect(page.getByRole("region", { name: /^Assets › / })).toHaveCount(1);
  await page.getByRole("button", { name: "Back to Summary" }).click();

  await table.getByRole("button", { name: "$25.00: entries for Suspense" }).click();
  await expect(page.getByText("Total Assets")).toBeVisible();
  await expect(page.getByRole("region", { name: /^Assets › / })).toHaveCount(6);
});

const PROFIT_AND_LOSS_TOTALS: readonly (readonly [label: string, figure: string])[] = [
  ["Total for Income", "$2,000.00"],
  ["Total for Cost of Goods Sold", "$250.00"],
  ["Gross Profit", "$1,750.00"],
  ["Total for Expenses", "$590.00"],
  ["Net Operating Income", "$1,160.00"],
  ["Total for Other Income", "$15.00"],
  ["Total for Other Expenses", "$60.00"],
  ["Net Other Income", "-$45.00"],
  ["Net Income", "$1,115.00"]
];

test("the Profit and Loss in QuickBooks' sections, every figure as worked by hand, from one request", async ({ page }) => {
  await seedCompanies(page, [company]);
  const requests = countRequests(page);
  const table = await openReport(page, "profit-loss", YEAR, "Net Income");
  expect(requests).toHaveLength(1);
  expect(await rows(table)).toEqual([
    ["Account", "Total"],
    ["Income", ""],
    ["Sales", "$2,000.00"],
    ["Total for Income", "$2,000.00"],
    ["Cost of Goods Sold", ""],
    ["Materials", "$250.00"],
    ["Total for Cost of Goods Sold", "$250.00"],
    ["Gross Profit", "$1,750.00"],
    ["Expenses", ""],
    ["Office", ""],
    ["Rent", "$500.00"],
    ["Total for Office", "$500.00"],
    ["Travel", "$90.00"],
    ["Total for Expenses", "$590.00"],
    ["Net Operating Income", "$1,160.00"],
    ["Other Income", ""],
    ["Interest", "$15.00"],
    ["Total for Other Income", "$15.00"],
    ["Other Expenses", ""],
    ["Office", ""],
    ["Fines", "$60.00"],
    ["Total for Office", "$60.00"],
    ["Total for Other Expenses", "$60.00"],
    ["Net Other Income", "-$45.00"],
    ["Net Income", "$1,115.00"]
  ]);

  await table.getByRole("button", { name: "$250.00: entries for Materials" }).click();
  await expect(page.getByText("Total Cost of Goods Sold")).toBeVisible();
  await expect(page.getByRole("region", { name: /^Expenses › / })).toHaveCount(1);
});

test("the Profit and Loss's months and comparison; a period without a section's figures leaves it out", async ({ page }) => {
  await seedCompanies(page, [company]);
  const table = await openReport(page, "profit-loss", "reportPeriod=custom&from=2026-01-01&to=2026-02-28&displayColumnsBy=months", "Net Income");
  expect(await rowCells(table, "Net Operating Income")).toEqual(["$2,000.00", "-$840.00", "$1,160.00"]);
  expect(await rowCells(table, "Net Other Income")).toEqual(["$15.00", "-$60.00", "-$45.00"]);
  expect(await rowCells(table, "Net Income")).toEqual(["$2,015.00", "-$900.00", "$1,115.00"]);

  await openReport(page, "profit-loss", "reportPeriod=custom&from=2026-02-01&to=2026-02-28&compareTo=previous_period", "Net Income");
  expect((await rowCells(table, "Gross Profit")).slice(0, 3)).toEqual(["-$250.00", "$2,000.00", "-$2,250.00"]);

  await openReport(page, "profit-loss", "reportPeriod=custom&from=2026-03-01&to=2026-03-31", "Net Income");
  expect((await rows(table)).map(([label]) => label)).toEqual(["Account", "Income", "Total for Income", "Gross Profit", "Expenses", "Total for Expenses", "Net Operating Income", "Net Income"]);
});

test("P&L Detail has the same sections and totals; a parent in two sections, and everything under it when chosen", async ({ page }) => {
  await seedCompanies(page, [company]);
  const requests = countRequests(page);
  const table = await openReport(page, "pl-detail", YEAR, "Net Income");
  expect(requests).toHaveLength(1);
  // A labelled row's cells: its label, its figure, and nothing under Balance.
  const totals = (await rows(table)).filter(([label]) => PROFIT_AND_LOSS_TOTALS.some(([each]) => each === label)).map(([label, figure]) => [label, figure]);
  expect(totals).toEqual(PROFIT_AND_LOSS_TOTALS.map((total) => [...total]));

  const offices = table.getByRole("button", { name: "Office", exact: true });
  await expect(offices).toHaveCount(2);
  await offices.first().click();
  await expect(offices.first()).toHaveAttribute("aria-expanded", "false");
  await expect(offices.last()).toHaveAttribute("aria-expanded", "true");
  await expect(table.getByText("Late fee")).toBeVisible();
  await expect(table.getByRole("button", { name: "Rent", exact: true })).toHaveCount(0);

  await openReport(page, "pl-detail", `${YEAR}&account=${encodeURIComponent("Expenses:Office")}`, "Total for Office");
  expect(await rowCells(table, "Total for Office")).toEqual(["$560.00", ""]);
  await expect(offices).toHaveCount(1);
});
