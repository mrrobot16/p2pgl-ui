import { expect, test, type Locator, type Page } from "@playwright/test";
import Big from "big.js";

import { seedCompanies, type TestCompany } from "@tests/e2e/companies";
import { seededCompany } from "@tests/e2e/seeded-books";

// The reports against the small seeded company (its figures are in
// tests/e2e/seeded-books.ts). Every total on screen is checked against
// gl-node's own answer for the same date.

/** gl-node's own answer to `query`, straight from the company's endpoint. */
async function askNode<Answer>(company: TestCompany, query: string, variables: Record<string, string>): Promise<Answer> {
  const response = await fetch(`${company.nodeUrl}/ledgers/${company.ledgerName}/graphql`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Api-Key": company.key },
    body: JSON.stringify({ query, variables })
  });
  const body = (await response.json()) as { data: Answer };
  return body.data;
}

/** gl-node's trial balance totals, one currency (USD). */
async function askTrialBalanceTotals(company: TestCompany, at: string): Promise<{ totalDebit: string; totalCredit: string }> {
  const answer = await askNode<{ trialBalance: { totalDebits: { number: string; currency: string }[]; totalCredits: { number: string; currency: string }[] } }>(
    company,
    "query($at: Date!) { trialBalance(at: $at) { totalDebits { number currency } totalCredits { number currency } } }",
    { at }
  );
  expect(answer.trialBalance.totalDebits.map((amount) => amount.currency)).toEqual(["USD"]);
  return { totalDebit: answer.trialBalance.totalDebits[0].number, totalCredit: answer.trialBalance.totalCredits[0].number };
}

/** gl-node's `net` for a range, one currency (USD): the Net Income the screen must show. */
async function askNet(company: TestCompany, from: string, to: string): Promise<string> {
  const answer = await askNode<{ incomeStatement: { net: { number: string; currency: string }[] } }>(
    company,
    "query($from: Date!, $to: Date!) { incomeStatement(from: $from, to: $to) { net { number currency } } }",
    { from, to }
  );
  expect(answer.incomeStatement.net.map((amount) => amount.currency)).toEqual(["USD"]);
  return answer.incomeStatement.net[0].number;
}

/** A table row by the text in its first cell, its cells' text after it. */
async function rowCells(table: Locator, label: string): Promise<string[]> {
  const row = table.getByRole("row").filter({ has: table.page().getByRole("cell", { name: label, exact: true }) });
  await expect(row).toHaveCount(1);
  return (await row.getByRole("cell").allInnerTexts()).map((text) => text.trim());
}

/** Turns `$1,590.75` back into a decimal for adding up in the test. */
function decimalOf(text: string): Big {
  return new Big(text.replace(/[^0-9.-]/g, "") || "0");
}

async function openTrialBalance(page: Page, query = ""): Promise<Locator> {
  await seedCompanies(page, [seededCompany("small")]);
  await page.goto(`/app/reports/trial-balance${query}`);
  const table = page.getByRole("table");
  await expect(table.getByRole("row").filter({ hasText: /^Total\b/ }).last()).toBeVisible();
  return table;
}

test("the rail's Reports goes to Standard Reports, which lists the built reports", async ({ page }) => {
  await seedCompanies(page, [seededCompany("small")]);
  await page.goto("/");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Reports" }).click();
  await expect(page).toHaveURL(/\/app\/reports$/);
  await expect(page.getByRole("heading", { name: "Standard Reports" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("link")).toHaveText(["Profit and Loss", "Balance Sheet", "Trial Balance", "P&L Detail"]);
  await page.getByRole("link", { name: "Trial Balance" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Trial Balance" })).toBeVisible();
  const rail = page.getByRole("navigation", { name: "Main" });
  await expect(rail.getByRole("link", { name: "Reports" })).toHaveAttribute("aria-current", "page");
  // Under /app, but in their own frame: no All apps sub menu, and Accounting isn't the current one.
  await expect(page.getByRole("navigation", { name: "All apps" })).toHaveCount(0);
  await expect(rail.getByRole("link", { name: "Accounting" })).not.toHaveAttribute("aria-current", "page");
});

test("the old app's /reports addresses are gone: the 404 page", async ({ page }) => {
  await seedCompanies(page, [seededCompany("small")]);
  await page.goto("/reports/profit-loss");
  await expect(page.getByRole("heading", { name: "Profit and Loss" })).toHaveCount(0);
  await expect(page.getByText(/could not be found|404/i).first()).toBeVisible();
});

test("the trial balance shows each account, nested, with section and parent totals", async ({ page }) => {
  const table = await openTrialBalance(page);
  await expect(page.getByRole("heading", { level: 2, name: "Trial Balance" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Trial Balance" }).getByText("seeded-small", { exact: true })).toBeVisible();

  expect(await table.getByRole("columnheader").allInnerTexts()).toEqual(["Account", "Debit", "Credit"]);
  // Assets:Bank has a row of its own, shown on its heading, and Checking under it.
  // Each figure with its currency (gl-node 0.6.0); an account's other side is empty.
  expect(await rowCells(table, "Bank")).toEqual(["Bank", "$250.50", ""]);
  expect(await rowCells(table, "Checking")).toEqual(["Checking", "$800.00", ""]);
  expect(await rowCells(table, "Total for Bank")).toEqual(["Total for Bank", "$1,050.50", "0.00"]);
  expect(await rowCells(table, "Total for Assets")).toEqual(["Total for Assets", "$1,050.50", "0.00"]);
  // Expenses:Office has no row: a heading with nothing on it, and its total.
  expect(await rowCells(table, "Office")).toEqual(["Office", "", ""]);
  expect(await rowCells(table, "Total for Office")).toEqual(["Total for Office", "$540.25", "0.00"]);
  expect(await rowCells(table, "Total for Income")).toEqual(["Total for Income", "0.00", "$550.50"]);
  expect(await rowCells(table, "Total for Liabilities")).toEqual(["Total for Liabilities", "0.00", "$40.25"]);
  expect(await rowCells(table, "Total for Equity")).toEqual(["Total for Equity", "0.00", "$1,000.00"]);
  expect(await rowCells(table, "Total")).toEqual(["Total", "$1,590.75", "$1,590.75"]);
  await expect(page.getByText(/^Accrual basis/)).toBeVisible();
});

test("the sections add up to gl-node's own totals, and the bottom row is gl-node's", async ({ page }) => {
  const table = await openTrialBalance(page);
  const node = await askTrialBalanceTotals(seededCompany("small"), new Date().toISOString().slice(0, 10));
  let debit = new Big(0);
  let credit = new Big(0);
  for (const section of ["Assets", "Liabilities", "Equity", "Income", "Expenses"]) {
    const [, sectionDebit, sectionCredit] = await rowCells(table, `Total for ${section}`);
    debit = debit.plus(decimalOf(sectionDebit));
    credit = credit.plus(decimalOf(sectionCredit));
  }
  expect(debit.eq(node.totalDebit)).toBe(true);
  expect(credit.eq(node.totalCredit)).toBe(true);
  const [, bottomDebit, bottomCredit] = await rowCells(table, "Total");
  expect(decimalOf(bottomDebit).eq(node.totalDebit)).toBe(true);
  expect(decimalOf(bottomCredit).eq(node.totalCredit)).toBe(true);
});

test("the date is in the address: a later date takes in a later entry, and survives a reload", async ({ page }) => {
  const table = await openTrialBalance(page, "?asOf=2099-12-31");
  await expect(page.getByLabel("As of")).toHaveValue("2099-12-31");
  await expect(page.getByText("As of 2099-12-31", { exact: true })).toBeVisible();
  expect(await rowCells(table, "Supplies")).toEqual(["Supplies", "$60.00", ""]);
  expect(await rowCells(table, "Total")).toEqual(["Total", "$1,610.50", "$1,610.50"]);

  await page.getByLabel("As of").fill("2026-02-28");
  await expect(page).toHaveURL(/asOf=2026-02-28/);
  await expect.poll(() => rowCells(table, "Total")).toEqual(["Total", "$1,290.75", "$1,290.75"]);
  await page.reload();
  await expect(page.getByLabel("As of")).toHaveValue("2026-02-28");
  await expect.poll(() => rowCells(table, "Total")).toEqual(["Total", "$1,290.75", "$1,290.75"]);
});

test("a collapsed section shows its total on its heading; Collapse all and Expand all", async ({ page }) => {
  const table = await openTrialBalance(page);
  await table.getByRole("button", { name: "Income" }).click();
  await expect(table.getByRole("button", { name: "Income" })).toHaveAttribute("aria-expanded", "false");
  expect(await rowCells(table, "Income")).toEqual(["Income", "0.00", "$550.50"]);
  await expect(table.getByRole("cell", { name: "Sales", exact: true })).toHaveCount(0);

  await table.getByRole("button", { name: "Office" }).click();
  expect(await rowCells(table, "Office")).toEqual(["Office", "$540.25", ""]);
  await expect(table.getByRole("cell", { name: "Total for Office" })).toHaveCount(0);

  await page.getByRole("button", { name: "Expand all" }).click();
  await expect(table.getByRole("cell", { name: "Sales", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Collapse all" }).click();
  await expect(table.getByRole("button", { name: /^(Bank|Office|Services)$/ })).toHaveCount(0);
  await expect(table.getByRole("cell", { name: /^Total for/ })).toHaveCount(0);
  expect(await rowCells(table, "Total")).toEqual(["Total", "$1,590.75", "$1,590.75"]);
});

test("a refused key says so, with Try again and Sign out", async ({ page }) => {
  const company = seededCompany("small");
  await seedCompanies(page, [{ ...company, key: "not-a-real-key" }]);
  await page.goto("/app/reports/trial-balance");
  // `me` is refused before the report asks anything.
  await expect(page.getByText("That key isn't accepted for this company.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
});

test("printing shows the statement without the controls", async ({ page }) => {
  await openTrialBalance(page);
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("button", { name: "Print" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Collapse all" })).toBeHidden();
  await expect(page.getByLabel("As of")).toBeHidden();
  await expect(page.getByRole("table")).toBeVisible();
});

// The Balance Sheet against the small seeded company. As of today its Net
// Income is 550.50 − 540.25 = 10.25; the 2099 entry turns it to −9.50.

async function openBalanceSheet(page: Page, query = ""): Promise<Locator> {
  await seedCompanies(page, [seededCompany("small")]);
  await page.goto(`/app/reports/balance-sheet${query}`);
  const table = page.getByRole("table");
  await expect(table.getByRole("cell", { name: "Total for Liabilities and Equity" })).toBeVisible();
  return table;
}

test("the balance sheet: assets, then liabilities and equity with Net Income, shown positive", async ({ page }) => {
  const table = await openBalanceSheet(page);
  await expect(page.getByRole("region", { name: "Balance Sheet" }).getByText(/^As of /)).toHaveText(/^As of [A-Z][a-z]+ \d{1,2}, \d{4}$/);
  expect(await table.getByRole("columnheader").allInnerTexts()).toEqual(["Account", "Total"]);
  expect(await rowCells(table, "Bank")).toEqual(["Bank", "$250.50"]);
  expect(await rowCells(table, "Checking")).toEqual(["Checking", "$800.00"]);
  expect(await rowCells(table, "Total for Assets")).toEqual(["Total for Assets", "$1,050.50"]);
  expect(await rowCells(table, "Card")).toEqual(["Card", "$40.25"]);
  expect(await rowCells(table, "Total for Liabilities")).toEqual(["Total for Liabilities", "$40.25"]);
  expect(await rowCells(table, "Opening-Balances")).toEqual(["Opening-Balances", "$1,000.00"]);
  expect(await rowCells(table, "Net Income")).toEqual(["Net Income", "$10.25"]);
  expect(await rowCells(table, "Total for Equity")).toEqual(["Total for Equity", "$1,010.25"]);
  expect(await rowCells(table, "Total for Liabilities and Equity")).toEqual(["Total for Liabilities and Equity", "$1,050.50"]);
  await expect(table.getByRole("cell", { name: "Net-Income" })).toHaveCount(0);
});

test("the balance sheet balances: assets equal liabilities and equity, as gl-node's rows add up", async ({ page }) => {
  const table = await openBalanceSheet(page, "?reportPeriod=all_dates");
  await expect(page.getByRole("region", { name: "Balance Sheet" }).getByText("All dates", { exact: true })).toBeVisible();
  expect(await rowCells(table, "Net Income")).toEqual(["Net Income", "-$9.50"]);
  expect(await rowCells(table, "Total for Liabilities")).toEqual(["Total for Liabilities", "$60.00"]);
  const [, assets] = await rowCells(table, "Total for Assets");
  const [, liabilitiesAndEquity] = await rowCells(table, "Total for Liabilities and Equity");
  expect(assets).toBe("$1,050.50");
  expect(liabilitiesAndEquity).toBe(assets);
});

test("the balance sheet's period: a preset, an edited date making it Custom, both kept in the address", async ({ page }) => {
  const table = await openBalanceSheet(page);
  const region = page.getByRole("region", { name: "Balance Sheet" });
  await page.getByLabel("Report period").selectOption("all_dates");
  await expect(page).toHaveURL(/reportPeriod=all_dates/);
  await expect(page.getByLabel("To", { exact: true })).toHaveValue("");
  await expect.poll(() => rowCells(table, "Net Income")).toEqual(["Net Income", "-$9.50"]);

  await page.getByLabel("To", { exact: true }).fill("2026-02-28");
  await expect(page).toHaveURL(/reportPeriod=custom/);
  await expect(page).toHaveURL(/to=2026-02-28/);
  await expect(page.getByLabel("Report period")).toHaveValue("custom");
  await expect(region.getByText("As of February 28, 2026", { exact: true })).toBeVisible();
  await expect.poll(() => rowCells(table, "Total for Assets")).toEqual(["Total for Assets", "$1,250.50"]);
  expect(await rowCells(table, "Net Income")).toEqual(["Net Income", "$210.25"]);

  await page.reload();
  await expect(page.getByLabel("To", { exact: true })).toHaveValue("2026-02-28");
  await expect(region.getByText("As of February 28, 2026", { exact: true })).toBeVisible();
  // The Trial Balance tab doesn't take a period.
  await expect(page.getByRole("navigation", { name: "Reports" }).getByRole("link", { name: "Trial Balance" })).toHaveAttribute("href", "/app/reports/trial-balance");
});

test("collapsing Liabilities and Equity shows its total on its heading", async ({ page }) => {
  const table = await openBalanceSheet(page);
  await table.getByRole("button", { name: "Liabilities and Equity" }).click();
  expect(await rowCells(table, "Liabilities and Equity")).toEqual(["Liabilities and Equity", "$1,050.50"]);
  await expect(table.getByRole("button", { name: "Equity", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Expand all" }).click();
  await table.getByRole("button", { name: "Equity", exact: true }).click();
  expect(await rowCells(table, "Equity")).toEqual(["Equity", "$1,010.25"]);
});

// The Profit and Loss against the small seeded company. In 2026 its income
// is 250.50 + 300.00 and its expenses 500.00 + 40.25, a profit of 10.25;
// over all dates the 2099 entry adds 19.75 of expenses, a loss of 9.50.
// The ranges are written out, so the figures don't move with the clock.

const YEAR_2026 = "?reportPeriod=custom&from=2026-01-01&to=2026-12-31";

async function openProfitAndLoss(page: Page, query: string): Promise<Locator> {
  await seedCompanies(page, [seededCompany("small")]);
  await page.goto(`/app/reports/profit-loss${query}`);
  const table = page.getByRole("table");
  await expect(table.getByRole("cell", { name: "Net Income", exact: true })).toBeVisible();
  return table;
}

test("the profit and loss: income, gross profit, expenses, then gl-node's net income", async ({ page }) => {
  const table = await openProfitAndLoss(page, YEAR_2026);
  const region = page.getByRole("region", { name: "Profit and Loss" });
  await expect(region.getByRole("heading", { level: 2, name: "Profit and Loss" })).toBeVisible();
  await expect(region.getByText("January 1-December 31, 2026", { exact: true })).toBeVisible();
  expect(await table.getByRole("columnheader").allInnerTexts()).toEqual(["Account", "Total"]);

  // Income is stored negative and shown positive; Services is a heading over Consulting.
  expect(await rowCells(table, "Sales")).toEqual(["Sales", "$250.50"]);
  expect(await rowCells(table, "Services")).toEqual(["Services", ""]);
  expect(await rowCells(table, "Consulting")).toEqual(["Consulting", "$300.00"]);
  expect(await rowCells(table, "Total for Services")).toEqual(["Total for Services", "$300.00"]);
  expect(await rowCells(table, "Total for Income")).toEqual(["Total for Income", "$550.50"]);
  expect(await rowCells(table, "Gross Profit")).toEqual(["Gross Profit", "$550.50"]);
  expect(await rowCells(table, "Rent")).toEqual(["Rent", "$500.00"]);
  expect(await rowCells(table, "Supplies")).toEqual(["Supplies", "$40.25"]);
  expect(await rowCells(table, "Total for Office")).toEqual(["Total for Office", "$540.25"]);
  expect(await rowCells(table, "Total for Expenses")).toEqual(["Total for Expenses", "$540.25"]);
  expect(await rowCells(table, "Net Operating Income")).toEqual(["Net Operating Income", "$10.25"]);
  expect(await rowCells(table, "Net Income")).toEqual(["Net Income", "$10.25"]);

  // Net Income is gl-node's net, and Total for Income less Total for Expenses comes to it.
  const net = await askNet(seededCompany("small"), "2026-01-01", "2026-12-31");
  expect(new Big(net).toFixed(2)).toBe("10.25");
  expect(decimalOf("550.50").minus(decimalOf("540.25")).eq(net)).toBe(true);
});

test("the profit and loss over all dates shows a loss, as gl-node's net", async ({ page }) => {
  const table = await openProfitAndLoss(page, "?reportPeriod=all_dates");
  await expect(page.getByRole("region", { name: "Profit and Loss" }).getByText("All dates", { exact: true })).toBeVisible();
  expect(await rowCells(table, "Supplies")).toEqual(["Supplies", "$60.00"]);
  expect(await rowCells(table, "Total for Expenses")).toEqual(["Total for Expenses", "$560.00"]);
  expect(await rowCells(table, "Net Income")).toEqual(["Net Income", "-$9.50"]);
  expect(new Big(await askNet(seededCompany("small"), "0001-01-01", "9999-12-31")).toFixed(2)).toBe("-9.50");
});

test("a profit and loss with nothing in its range shows both sections, empty, and zero", async ({ page }) => {
  const table = await openProfitAndLoss(page, "?reportPeriod=custom&from=2025-01-01&to=2025-12-31");
  expect(await rowCells(table, "Total for Income")).toEqual(["Total for Income", "0.00"]);
  expect(await rowCells(table, "Total for Expenses")).toEqual(["Total for Expenses", "0.00"]);
  expect(await rowCells(table, "Net Income")).toEqual(["Net Income", "0.00"]);
});

test("the period goes with the tab from the profit and loss to the balance sheet, and survives a reload", async ({ page }) => {
  const table = await openProfitAndLoss(page, YEAR_2026);
  await page.getByLabel("From", { exact: true }).fill("2026-03-01");
  await expect(page).toHaveURL(/from=2026-03-01/);
  await expect(page.getByRole("region", { name: "Profit and Loss" }).getByText("March 1-December 31, 2026", { exact: true })).toBeVisible();
  // March: the consulting and the rent only.
  await expect.poll(() => rowCells(table, "Net Income")).toEqual(["Net Income", "-$200.00"]);

  await page.reload();
  await expect(page.getByLabel("From", { exact: true })).toHaveValue("2026-03-01");
  await expect.poll(() => rowCells(table, "Net Income")).toEqual(["Net Income", "-$200.00"]);

  await page.getByRole("navigation", { name: "Reports" }).getByRole("link", { name: "Balance Sheet" }).click();
  await expect(page).toHaveURL(/\/reports\/balance-sheet\?.*to=2026-12-31/);
  await expect(page.getByRole("region", { name: "Balance Sheet" }).getByText("As of December 31, 2026", { exact: true })).toBeVisible();
});

test("collapsing the profit and loss leaves the totals and net income", async ({ page }) => {
  const table = await openProfitAndLoss(page, YEAR_2026);
  await page.getByRole("button", { name: "Collapse all" }).click();
  expect(await rowCells(table, "Income")).toEqual(["Income", "$550.50"]);
  expect(await rowCells(table, "Expenses")).toEqual(["Expenses", "$540.25"]);
  await expect(table.getByRole("cell", { name: "Sales", exact: true })).toHaveCount(0);
  expect(await rowCells(table, "Net Income")).toEqual(["Net Income", "$10.25"]);
});

// Display columns by: one gl-node report per column, each adding up its own
// totals; the Profit and Loss's Total is gl-node's report for the whole
// range, never the columns added up.

const FIRST_QUARTER = "reportPeriod=custom&from=2026-01-01&to=2026-03-31";

test("the profit and loss by months: a column per month, then gl-node's Total", async ({ page }) => {
  const table = await openProfitAndLoss(page, `?${FIRST_QUARTER}&displayColumnsBy=months`);
  await expect(page.getByLabel("Display columns by")).toHaveValue("months");
  expect(await table.getByRole("columnheader").allInnerTexts()).toEqual(["Account", "Jan 2026", "Feb 2026", "Mar 2026", "Total"]);
  expect(await rowCells(table, "Sales")).toEqual(["Sales", "", "$250.50", "", "$250.50"]);
  expect(await rowCells(table, "Total for Income")).toEqual(["Total for Income", "0.00", "$250.50", "$300.00", "$550.50"]);
  expect(await rowCells(table, "Total for Expenses")).toEqual(["Total for Expenses", "0.00", "$40.25", "$500.00", "$540.25"]);
  expect(await rowCells(table, "Net Income")).toEqual(["Net Income", "0.00", "$210.25", "-$200.00", "$10.25"]);

  await page.reload();
  await expect(page.getByLabel("Display columns by")).toHaveValue("months");
  await expect(table.getByRole("columnheader")).toHaveCount(5);
});

test("the balance sheet by months: each column as of its month's end, with no Total", async ({ page }) => {
  await seedCompanies(page, [seededCompany("small")]);
  await page.goto(`/app/reports/balance-sheet?${FIRST_QUARTER}`);
  const card = page.getByRole("region", { name: "Balance Sheet" });
  const table = card.getByRole("table");
  await expect(table.getByRole("columnheader")).toHaveCount(2);
  const total = await rowCells(table, "Checking");
  expect(total).toEqual(["Checking", "$800.00"]);

  // The months' answer held back: meanwhile the last answer stays, dimmed, under its own heading.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/ledgers/*/graphql", async (route) => {
    await held;
    await route.continue();
  });
  await page.getByLabel("Display columns by").selectOption("months");
  await expect(page).toHaveURL(/displayColumnsBy=months/);
  await expect(card).toHaveAttribute("aria-busy", "true");
  await expect(table.getByRole("columnheader")).toHaveCount(2);
  expect(await rowCells(table, "Checking")).toEqual(total);
  release();

  await expect(card).toHaveAttribute("aria-busy", "false");
  await expect(table.getByRole("columnheader")).toHaveText(["Account", "Jan 2026", "Feb 2026", "Mar 2026"]);
  await expect(card.getByText("January 1-March 31, 2026", { exact: true })).toBeVisible();
  expect(await rowCells(table, "Checking")).toEqual(["Checking", "$1,000.00", "$1,000.00", "$800.00"]);
  expect(await rowCells(table, "Net Income")).toEqual(["Net Income", "", "$210.25", "$10.25"]);
  expect(await rowCells(table, "Total for Assets")).toEqual(["Total for Assets", "$1,000.00", "$1,250.50", "$1,050.50"]);
  expect(await rowCells(table, "Total for Liabilities and Equity")).toEqual(["Total for Liabilities and Equity", "$1,000.00", "$1,250.50", "$1,050.50"]);
});

test("fourteen columns go to gl-node as two requests, seven reports each", async ({ page }) => {
  await seedCompanies(page, [seededCompany("small")]);
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/ledgers/") && request.method() === "POST") requests.push(request.postData() ?? "");
  });
  await page.goto(`/app/reports/profit-loss?${FIRST_QUARTER}&displayColumnsBy=weeks`);
  const table = page.getByRole("table");
  await expect(table.getByRole("cell", { name: "Net Income", exact: true })).toBeVisible();
  const headers = await table.getByRole("columnheader").allInnerTexts();
  expect(headers).toHaveLength(15);
  expect([headers[1], headers[13], headers[14]]).toEqual(["Jan 1", "Mar 26", "Total"]);
  expect((await rowCells(table, "Net Income")).at(-1)).toBe("$10.25");
  expect(requests.map((body) => body.match(/incomeStatement\(/g)?.length)).toEqual([7, 7]);
});

// Compare to: the range and the compared period, each its own gl-node
// answer. Change ($) and Change (%) wait for gl-node's ruling on taking one
// report from another (docs/parity/reports.md).

test("the profit and loss compared with the previous period: two columns, then the change", async ({ page }) => {
  const table = await openProfitAndLoss(page, "?reportPeriod=custom&from=2026-03-01&to=2026-03-31");
  await page.getByLabel("Compare to").selectOption("previous_period");
  await expect(page).toHaveURL(/compareTo=previous_period/);
  await expect(table.getByRole("columnheader")).toHaveText(["Account", "March 1-March 31, 2026", "Previous Period", "Change ($)", "Change (%)"]);
  // March: the consulting and the rent; the 31 days before (January 29 to February 28): the sale and the paper.
  expect(await rowCells(table, "Sales")).toEqual(["Sales", "", "$250.50", "-$250.50", "-100.0%"]);
  expect(await rowCells(table, "Consulting")).toEqual(["Consulting", "$300.00", "", "$300.00", "100.0%"]);
  // -$200.00 against $210.25: -$410.25, -195.1%.
  expect(await rowCells(table, "Net Income")).toEqual(["Net Income", "-$200.00", "$210.25", "-$410.25", "-195.1%"]);

  await page.reload();
  await expect(page.getByLabel("Compare to")).toHaveValue("previous_period");
  await expect(table.getByRole("columnheader")).toHaveCount(5);
});

test("the balance sheet compared with the previous year, and columns win over a comparison", async ({ page }) => {
  await seedCompanies(page, [seededCompany("small")]);
  await page.goto(`/app/reports/balance-sheet?${FIRST_QUARTER}&compareTo=previous_year`);
  const table = page.getByRole("table");
  await expect(table.getByRole("columnheader")).toHaveText(["Account", "As of March 31, 2026", "As of March 31, 2025", "Change ($)", "Change (%)"]);
  // Nothing a year before: the whole figure is the change, 100%.
  expect(await rowCells(table, "Total for Assets")).toEqual(["Total for Assets", "$1,050.50", "0.00", "$1,050.50", "100.0%"]);
  expect(await rowCells(table, "Total for Liabilities and Equity")).toEqual(["Total for Liabilities and Equity", "$1,050.50", "0.00", "$1,050.50", "100.0%"]);

  await page.getByLabel("Display columns by").selectOption("months");
  await expect(table.getByRole("columnheader")).toHaveText(["Account", "Jan 2026", "Feb 2026", "Mar 2026"]);
  await expect(page.getByLabel("Compare to")).toHaveValue("previous_year");
});

// Drill-down: the entries behind a section's figures, from gl-node's
// journal. Every total is the report's own figure.

/** A drill-down account block's heading figure and its entries, as text. */
async function drillBlock(page: Page, title: string): Promise<{ heading: string; entries: string[][] }> {
  const block = page.getByRole("region", { name: title, exact: true });
  const heading = (await block.locator("div").first().innerText()).replace(/\s+/g, " ").trim();
  const rows = block.locator("tbody tr");
  const entries = await Promise.all((await rows.all()).map(async (row) => (await row.getByRole("cell").allInnerTexts()).map((text) => text.trim())));
  return { heading, entries };
}

test("clicking an expense opens the section's entries, with the report's totals, and Back to Summary returns", async ({ page }) => {
  const table = await openProfitAndLoss(page, YEAR_2026);
  await table.getByRole("button", { name: "$40.25: entries for Supplies" }).click();

  const trail = page.getByRole("navigation", { name: "Drill-down" });
  await expect(trail).toContainText("Profit and Loss");
  await expect(trail).toContainText("Expenses");
  await expect(page.getByRole("button", { name: "Back to Summary" })).toBeFocused();
  expect(await drillBlock(page, "Expenses › Office › Rent")).toEqual({ heading: "Expenses › Office › Rent $500.00", entries: [["03/31/2026", "March rent", "—", "$500.00"]] });
  expect(await drillBlock(page, "Expenses › Office › Supplies")).toEqual({ heading: "Expenses › Office › Supplies $40.25", entries: [["02/04/2026", "Paper", "—", "$40.25"]] });
  await expect(page.getByText("Total Expenses", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Expand all" })).toHaveCount(0);

  await page.getByRole("button", { name: "Back to Summary" }).click();
  await expect(table.getByRole("cell", { name: "Net Income", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Expand all" })).toBeVisible();
});

test("a balance sheet drill-down lists everything up to its date, newest first", async ({ page }) => {
  await seedCompanies(page, [seededCompany("small")]);
  await page.goto(`/app/reports/balance-sheet?${FIRST_QUARTER}`);
  await page.getByRole("table").getByRole("button", { name: "$800.00: entries for Checking" }).click();
  expect(await drillBlock(page, "Assets › Bank › Checking")).toEqual({
    heading: "Assets › Bank › Checking $800.00",
    entries: [
      ["03/31/2026", "March rent", "—", "-$500.00"],
      ["03/10/2026", "Advice", "—", "$300.00"],
      ["01/02/2026", "Opening balance", "—", "$1,000.00"]
    ]
  });
  expect(await drillBlock(page, "Assets › Bank")).toEqual({ heading: "Assets › Bank $250.50", entries: [["02/03/2026", "Sale", "—", "$250.50"]] });
});

test("a drill-down from a column covers that column's dates only", async ({ page }) => {
  const table = await openProfitAndLoss(page, `?${FIRST_QUARTER}&displayColumnsBy=months`);
  await table.getByRole("button", { name: "$250.50: entries for Sales, Feb 2026" }).click();
  await expect(page.getByRole("navigation", { name: "Drill-down" })).toContainText("Income, Feb 2026");
  expect(await drillBlock(page, "Income › Sales")).toEqual({ heading: "Income › Sales $250.50", entries: [["02/03/2026", "Sale", "—", "$250.50"]] });
  // Consulting has nothing in February: no block for it.
  await expect(page.getByRole("region", { name: "Income › Services › Consulting" })).toHaveCount(0);
});

test("on 10,000 entries, a section's drill-down asks for its accounts' pages together, seven at most to a request", { tag: "@large-books" }, async ({ page }) => {
  await seedCompanies(page, [seededCompany("large")]);
  await page.goto("/app/reports/profit-loss?reportPeriod=all_dates");
  const table = page.getByRole("table");
  await expect(table.getByRole("cell", { name: "Net Income", exact: true })).toBeVisible();
  // The expense accounts with a figure (the generator happens to use seven of its fourteen).
  const expenseAccounts = /^\$[\d,.]+: entries for (Rent|Supplies|Utilities|Airfare|Hotels|Meals|Wages|Taxes|Software|Insurance|Ads|Events|Bank-Fees|Repairs)$/;
  const accountCount = await table.getByRole("button", { name: expenseAccounts }).count();
  expect(accountCount).toBeGreaterThan(0);

  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/ledgers/") && request.method() === "POST") requests.push(request.postData() ?? "");
  });
  await table.getByRole("button", { name: expenseAccounts }).first().click();
  await expect(page.getByRole("region", { name: /^Expenses › / })).toHaveCount(accountCount);
  await expect(page.getByRole("region", { name: /^Expenses › / }).first().locator("tbody tr").first()).toBeVisible();
  const perRequest = requests.map((body) => body.match(/journal\(/g)?.length ?? 0);
  expect(perRequest.every((count) => count <= 7)).toBe(true);
  expect(perRequest.reduce((sum, count) => sum + count, 0)).toBe(accountCount);
});
