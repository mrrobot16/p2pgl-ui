import { expect, test, type Locator, type Page } from "@playwright/test";

import { seedCompanies, type TestCompany } from "@tests/e2e/companies";
import { seededCompany } from "@tests/e2e/seeded-books";

// The chart of accounts against the small seeded company (its accounts and
// figures are in tests/e2e/seeded-books.ts). Balances are as of today.

/** A table row by the text in its first cell (beside any collapse button), its cells' text after it. */
async function rowCells(table: Locator, label: string): Promise<string[]> {
  const row = table.locator("tbody tr").filter({ has: table.page().locator("td:first-child", { hasText: new RegExp(`^${label}$`) }) });
  await expect(row).toHaveCount(1);
  return (await row.getByRole("cell").allInnerTexts()).map((text) => text.trim());
}

async function openChart(page: Page): Promise<Locator> {
  await seedCompanies(page, [seededCompany("small")]);
  await page.goto("/app/chart-of-accounts");
  const table = page.getByRole("table");
  await expect(table.getByRole("cell", { name: "Checking", exact: true })).toBeVisible();
  return table;
}

/** gl-node's own balance for one account, as `account(name, at)` gives it. */
async function askBalance(company: TestCompany, name: string, at: string): Promise<{ number: string; currency: string }[]> {
  const response = await fetch(`${company.nodeUrl}/ledgers/${company.ledgerName}/graphql`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Api-Key": company.key },
    body: JSON.stringify({ query: "query($name: String!, $at: Date) { account(name: $name, at: $at) { balances { number currency } } }", variables: { name, at } })
  });
  const body = (await response.json()) as { data: { account: { balances: { number: string; currency: string }[] } } };
  return body.data.account.balances;
}

test("/app opens the first page the key may: the chart, where the node doesn't hold the company's banks", async ({ page }) => {
  await seedCompanies(page, [seededCompany("small")]);
  await page.goto("/app");
  await expect(page).toHaveURL(/\/app\/chart-of-accounts$/);
});

test("the sub menu opens the chart inside the All apps frame", async ({ page }) => {
  await seedCompanies(page, [seededCompany("small")]);
  await page.goto("/app/transactions");
  await page.getByRole("button", { name: "Show sub menu" }).click();
  await page.getByRole("link", { name: "Chart of Accounts" }).click();
  await expect(page).toHaveURL(/\/app\/chart-of-accounts$/);
  await expect(page.getByRole("heading", { level: 1, name: "Chart of accounts" })).toBeVisible();
  await expect(page).toHaveTitle(/Chart of Accounts/);
});

test("every open account, nested under its root, with its currency, and balances for balance sheet accounts", async ({ page }) => {
  const table = await openChart(page);
  expect(await table.getByRole("columnheader").allInnerTexts()).toEqual(["Name", "Account type", "Detail type", "Currency", "Balance", "Bank balance", "Action"]);
  const names = await table.locator("tbody tr td:first-child").allInnerTexts();
  expect(names.map((name) => name.trim())).toEqual(["Assets", "Bank", "Checking", "Liabilities", "Card", "Equity", "Opening-Balances", "Income", "Sales", "Services", "Consulting", "Expenses", "Office", "Rent", "Supplies"]);

  expect(await rowCells(table, "Checking")).toEqual(["Checking", "", "", "USD", "$800.00", "--", "View register"]);
  // Bank has a balance of its own and Checking under it.
  expect(await rowCells(table, "Bank")).toEqual(["Bank", "", "", "USD", "$1,050.50", "--", "View register"]);
  expect(await rowCells(table, "Assets")).toEqual(["Assets", "", "", "", "$1,050.50", "", ""]);
  expect(await rowCells(table, "Card")).toEqual(["Card", "", "", "USD", "$40.25", "--", "View register"]);
  // Income and expense accounts show no balance, as QuickBooks, and Run report where the others have View register.
  expect(await rowCells(table, "Rent")).toEqual(["Rent", "", "", "USD", "", "--", "Run report"]);
  // Office is no account of its own: no currency, no bank balance.
  expect(await rowCells(table, "Office")).toEqual(["Office", "", "", "", "", "", ""]);
  await expect(page.getByText("1 - 8", { exact: true })).toBeVisible();
});

test("balances equal gl-node's own for the account", async ({ page }) => {
  const table = await openChart(page);
  const today = new Date();
  const at = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  for (const [label, name] of [
    ["Checking", "Assets:Bank:Checking"],
    ["Card", "Liabilities:Card"],
    ["Opening-Balances", "Equity:Opening-Balances"]
  ]) {
    const [balance] = await askBalance(seededCompany("small"), name, at);
    const shown = (await rowCells(table, label))[4];
    expect(shown.replace(/[$,]/g, "")).toBe(Math.abs(Number(balance.number)).toFixed(2));
  }
});

test("filtering by name keeps the matches and where they sit; collapsing and expanding", async ({ page }) => {
  const table = await openChart(page);
  await page.getByLabel("Filter by name").fill("check");
  await expect(table.locator("tbody tr")).toHaveCount(3);
  // Checking, and Bank above it, an account of its own.
  await expect(page.getByText("1 - 2", { exact: true })).toBeVisible();
  await page.getByLabel("Filter by name").fill("");
  await expect(table.locator("tbody tr")).toHaveCount(15);

  await table.getByRole("button", { name: "Collapse Assets" }).click();
  await expect(table.getByRole("cell", { name: "Checking", exact: true })).toHaveCount(0);
  expect(await rowCells(table, "Assets")).toEqual(["Assets", "", "", "", "$1,050.50", "", ""]);
  await table.getByRole("button", { name: "Expand Assets" }).click();
  await expect(table.getByRole("cell", { name: "Checking", exact: true })).toBeVisible();
});

test("open in a new window opens the same page", async ({ page, context }) => {
  await openChart(page);
  const opened = context.waitForEvent("page");
  await page.getByRole("button", { name: "Open in a new window" }).click();
  const newPage = await opened;
  await newPage.waitForLoadState();
  expect(newPage.url()).toBe(page.url());
});

test("full screen turns on and off, or says it isn't available", async ({ page }) => {
  await openChart(page);
  await page.getByRole("button", { name: "Toggle full screen" }).click();
  // Headless browsers may refuse full screen; either way the page says what happened.
  await expect.poll(async () => (await page.evaluate(() => document.fullscreenElement !== null)) || (await page.getByText("Full screen isn't available in this browser").count()) > 0).toBe(true);
});
