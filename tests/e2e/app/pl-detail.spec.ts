import { expect, test, type Locator, type Page } from "@playwright/test";

import { grantKey, seedCompanies, type TestCompany } from "@tests/e2e/companies";
import { LARGE_ENTRY_COUNT, seededCompany } from "@tests/e2e/seeded-books";

// P&L Detail (docs/parity/pl-detail.md) against the small seeded company
// (its books are in tests/e2e/seeded-books.ts): 2026 holds one line on
// each income and expense account; Supplies has a second, on 2099-01-15.

const YEAR = "?reportPeriod=custom&from=2026-01-01&to=2026-12-31";

// A key of its own on the small company: gl-node's rate limit counts per key, and the other report tests share the seeded one.
let small: TestCompany;
test.beforeAll(async () => {
  small = await grantKey(seededCompany("small"), "READ", "E2E P&L Detail");
});

async function openReport(page: Page, query = YEAR): Promise<Locator> {
  await seedCompanies(page, [small]);
  await page.goto(`/app/reports/pl-detail${query}`);
  const table = page.getByRole("region", { name: "P&L Detail" }).getByRole("table");
  await expect(table.getByRole("cell", { name: /^Total for / }).first()).toBeVisible();
  return table;
}

/** Each row's cells' text, top to bottom, empty cells left out. */
async function rowTexts(table: Locator): Promise<string[][]> {
  const rows = await table.locator("tbody tr").all();
  return Promise.all(rows.map(async (row) => (await row.getByRole("cell").allInnerTexts()).map((text) => text.trim()).filter((text) => text !== "")));
}

test("Standard Reports lists P&L Detail, a tab of the report row that keeps the period", async ({ page }) => {
  await seedCompanies(page, [small]);
  await page.goto("/app/reports");
  await page.getByRole("main").getByRole("link", { name: "P&L Detail" }).click();
  await expect(page).toHaveURL(/\/app\/reports\/pl-detail$/);
  await expect(page.getByRole("heading", { level: 1, name: "P&L Detail" })).toBeVisible();
  await expect(page).toHaveTitle(/P&L Detail/);
  const tabs = page.getByRole("navigation", { name: "Reports" });
  await expect(tabs.getByRole("link", { name: "P&L Detail" })).toHaveAttribute("aria-current", "page");

  await page.getByLabel("Report period").selectOption("all_dates");
  await expect(tabs.getByRole("link", { name: "Profit and Loss" })).toHaveAttribute("href", "/app/reports/profit-loss?reportPeriod=all_dates");
  await tabs.getByRole("link", { name: "Profit and Loss" }).click();
  await expect(tabs.getByRole("link", { name: "P&L Detail" })).toHaveAttribute("href", "/app/reports/pl-detail?reportPeriod=all_dates");
});

test("a year's report: one table, each account's lines then Total for it, the sections' totals and Net Income", async ({ page }) => {
  const table = await openReport(page);
  const region = page.getByRole("region", { name: "P&L Detail" });
  await expect(region.getByRole("heading", { level: 2, name: "P&L Detail" })).toBeVisible();
  await expect(region.getByText("seeded-small", { exact: true })).toBeVisible();
  await expect(region.getByText("January 1-December 31, 2026", { exact: true })).toBeVisible();
  expect(await table.getByRole("columnheader").allInnerTexts()).toEqual(["Date", "No.", "Payee", "Memo", "Split", "Amount", "Balance"]);
  expect(await rowTexts(table)).toEqual([
    ["Income"],
    ["Sales"],
    ["02/03/2026", "Customer", "Sale", "Assets › Bank", "$250.50", "$250.50"],
    ["Total for Sales", "$250.50"],
    ["Services"],
    ["Consulting"],
    ["03/10/2026", "Client", "Advice", "Assets › Bank › Checking", "$300.00", "$300.00"],
    ["Total for Consulting", "$300.00"],
    ["Total for Services", "$300.00"],
    ["Total for Income", "$550.50"],
    ["Gross Profit", "$550.50"],
    ["Expenses"],
    ["Office"],
    ["Rent"],
    ["03/31/2026", "Landlord", "March rent", "Assets › Bank › Checking", "$500.00", "$500.00"],
    ["Total for Rent", "$500.00"],
    ["Supplies"],
    ["02/04/2026", "Shop", "Paper", "Liabilities › Card", "$40.25", "$40.25"],
    ["Total for Supplies", "$40.25"],
    ["Total for Office", "$540.25"],
    ["Total for Expenses", "$540.25"],
    ["Net Operating Income", "$10.25"],
    ["Net Income", "$10.25"]
  ]);

  // Collapsed, an account is its heading with its total.
  await table.getByRole("button", { name: "Office", exact: true }).click();
  await expect(table.getByRole("row").filter({ hasText: /^Office/ })).toHaveText(/Office\s*\$540\.25/);
  await expect(table.getByText("Paper", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Expand all" }).click();
  await expect(table.getByText("Paper", { exact: true })).toBeVisible();
});

test("Balance runs from the period's start, not from the account's first line", async ({ page }) => {
  const table = await openReport(page, "?reportPeriod=all_dates");
  expect((await rowTexts(table)).filter((row) => ["Paper", "Toner"].includes(row[2]))).toEqual([
    ["02/04/2026", "Shop", "Paper", "Liabilities › Card", "$40.25", "$40.25"],
    ["01/15/2099", "Shop", "Toner", "Liabilities › Card", "$19.75", "$60.00"]
  ]);

  await page.getByLabel("From", { exact: true }).fill("2026-03-01");
  await expect(page).toHaveURL(/from=2026-03-01/);
  await expect(table.getByText("Paper", { exact: true })).toHaveCount(0);
  await expect.poll(async () => (await rowTexts(table)).find((row) => row[2] === "Toner")).toEqual(["01/15/2099", "Shop", "Toner", "Liabilities › Card", "$19.75", "$19.75"]);
});

test("the Account filter shows an account and those under it, in the address; one it doesn't know means every account", async ({ page }) => {
  const table = await openReport(page);
  await page.getByRole("combobox", { name: "Account", exact: true }).selectOption({ label: "Expenses › Office" });
  await expect(page).toHaveURL(/account=Expenses%3AOffice/);
  const region = page.getByRole("region", { name: "P&L Detail" });
  await expect(region.getByRole("heading", { level: 2, name: "P&L Detail — Expenses › Office" })).toBeVisible();
  await expect.poll(() => rowTexts(table)).toEqual([
    ["Office"],
    ["Rent"],
    ["03/31/2026", "Landlord", "March rent", "Assets › Bank › Checking", "$500.00", "$500.00"],
    ["Total for Rent", "$500.00"],
    ["Supplies"],
    ["02/04/2026", "Shop", "Paper", "Liabilities › Card", "$40.25", "$40.25"],
    ["Total for Supplies", "$40.25"],
    ["Total for Office", "$540.25"]
  ]);

  await page.reload();
  await expect(page.getByRole("combobox", { name: "Account", exact: true })).toHaveValue("Expenses:Office");
  await expect(region.getByRole("heading", { level: 2, name: "P&L Detail — Expenses › Office" })).toBeVisible();

  await page.goto(`/app/reports/pl-detail${YEAR}&account=Expenses%3ANowhere`);
  await expect(table.getByRole("cell", { name: "Net Income", exact: true })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Account", exact: true })).toHaveValue("");
  await expect(region.getByRole("heading", { level: 2, name: "P&L Detail" })).toBeVisible();
});

test("Run report on the chart opens the account's P&L Detail for the Profit and Loss's default period", async ({ page }) => {
  await seedCompanies(page, [small]);
  await page.goto("/app/chart-of-accounts");
  await page.getByRole("link", { name: "Run report, Rent" }).click();
  await expect(page).toHaveURL(/\/app\/reports\/pl-detail\?account=Expenses%3AOffice%3ARent$/);
  await expect(page.getByRole("heading", { level: 2, name: "P&L Detail — Expenses › Office › Rent" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Account", exact: true })).toHaveValue("Expenses:Office:Rent");
  await expect(page.getByRole("link", { name: "Run report, Checking" })).toHaveCount(0);
});

test("a line opens its entry, kept in the address", async ({ page }) => {
  await openReport(page);
  await page.getByRole("button", { name: "02/04/2026: open this transaction" }).click();
  const dialog = page.getByRole("dialog", { name: "Transaction" });
  await expect(dialog.getByText("Paper")).toBeVisible();
  await expect(page).toHaveURL(/&txid=/);
  await page.reload();
  await expect(page.getByRole("dialog", { name: "Transaction" }).getByText("Paper")).toBeVisible();
  await page.getByRole("dialog", { name: "Transaction" }).getByRole("button", { name: "Close" }).click();
  await expect(page).not.toHaveURL(/txid=/);
});

test("a period with no activity says so", async ({ page }) => {
  await seedCompanies(page, [small]);
  await page.goto("/app/reports/pl-detail?reportPeriod=custom&from=2030-01-01&to=2030-12-31");
  await expect(page.getByText("No income or expense activity in this period.")).toBeVisible();
});

test("past the first request's lines, the rest are asked for until the total, with Loading more lines… meanwhile", async ({ page }) => {
  await seedCompanies(page, [small]);
  // The first request asks for one line a root, so each root's second line comes after.
  await page.route(/\/ledgers\/.+\/graphql$/, async (route) => {
    const body = route.request().postDataJSON() as { query: string; variables: Record<string, unknown> };
    if (body.query.includes("query PlDetail(")) return route.continue({ postData: JSON.stringify({ ...body, variables: { ...body.variables, limit: 1 } }) });
    if (body.query.includes("query PlDetailMore(")) await new Promise((resolve) => setTimeout(resolve, 700));
    return route.continue();
  });
  const more: string[] = [];
  page.on("request", (request) => {
    if (request.postData()?.includes("query PlDetailMore(")) more.push(String((request.postDataJSON() as { variables: { account: string } }).variables.account));
  });
  await page.goto(`/app/reports/pl-detail${YEAR}`);
  await expect(page.getByRole("status").filter({ hasText: "Loading more lines…" })).toBeVisible();
  const table = page.getByRole("region", { name: "P&L Detail" }).getByRole("table");
  await expect(table.getByText("Advice", { exact: true })).toBeVisible();
  await expect(page.getByText("Loading more lines…")).toHaveCount(0);
  expect(more.sort()).toEqual(["Expenses", "Income"]);
  expect((await rowTexts(table)).filter((row) => row[0]?.includes("/2026")).map((row) => row[2])).toEqual(["Sale", "Advice", "March rent", "Paper"]);
});

test("on 10,000 entries, all dates: as many lines as fit in the first request, then the rest until the total", { tag: "@large-books" }, async ({ page }) => {
  await seedCompanies(page, [seededCompany("large")]);
  const requests: { query: string; variables: Record<string, unknown> }[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/ledgers/") && request.method() === "POST") requests.push(request.postDataJSON() as { query: string; variables: Record<string, unknown> });
  });
  await page.goto("/app/reports/pl-detail?reportPeriod=all_dates");
  const table = page.getByRole("region", { name: "P&L Detail" }).getByRole("table");
  await expect(table.getByRole("cell", { name: "Net Income", exact: true })).toBeVisible({ timeout: 15_000 });
  // Each entry has one income or expense line (a CSS locator: naming 70,000 cells by role is slow).
  await expect(table.locator('tbody button[aria-label$=": open this transaction"]')).toHaveCount(LARGE_ENTRY_COUNT);
  await expect(page.getByText("Loading more lines…")).toHaveCount(0);
  const first = requests.filter((request) => request.query.includes("query PlDetail("));
  const more = requests.filter((request) => request.query.includes("query PlDetailMore("));
  // gl-node takes the first request's two pages at the most their weight allows (it refuses one over it whole).
  expect(first.map((request) => request.variables.limit)).toEqual([7300]);
  // The books' income passes it over all dates: its next lines, in one more request.
  expect(more.map((request) => [request.variables.account, request.variables.offset])).toEqual([["Income", 7300]]);
});
