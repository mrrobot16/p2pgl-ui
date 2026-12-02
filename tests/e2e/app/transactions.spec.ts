import { expect, test, type Locator, type Page } from "@playwright/test";

import { seedCompanies } from "@tests/e2e/companies";
import { LARGE_ENTRY_COUNT, seededCompany } from "@tests/e2e/seeded-books";

// The Transactions list against the seeded companies (tests/e2e/seeded-books.ts).
// The small company's entries, oldest first: the opening balance (January 2),
// the sale, the paper, the advice, the March rent, and the toner in 2099.

const YEAR_2026 = "?reportPeriod=custom&from=2026-01-01&to=2026-12-31";

async function openList(page: Page, query: string, which: "small" | "large" = "small"): Promise<Locator> {
  await seedCompanies(page, [seededCompany(which)]);
  await page.goto(`/app/transactions${query}`);
  const table = page.getByRole("table");
  await expect(table.locator("tbody tr").first().getByRole("button")).toBeVisible();
  return table;
}

async function rowTexts(table: Locator): Promise<string[][]> {
  return Promise.all((await table.locator("tbody tr").all()).map(async (row) => (await row.getByRole("cell").allInnerTexts()).map((text) => text.trim())));
}

test("Transactions is in the sub menu, and starts on the last 12 months", async ({ page }) => {
  await seedCompanies(page, [seededCompany("small")]);
  await page.goto("/app/chart-of-accounts");
  await page.getByRole("button", { name: "Show sub menu" }).click();
  await page.getByRole("link", { name: "Transactions", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/transactions$/);
  await expect(page.getByRole("heading", { level: 1, name: "Transactions" })).toBeVisible();
  await expect(page.getByLabel("Dates")).toHaveValue("last_12_months");
});

test("every entry in the range, newest first, with its accounts and amount", async ({ page }) => {
  const table = await openList(page, YEAR_2026);
  expect(await table.getByRole("columnheader").allInnerTexts()).toEqual(["Date", "No.", "Payee", "Description", "Accounts", "Amount"]);
  expect(await rowTexts(table)).toEqual([
    ["03/31/2026", "", "Landlord", "March rent", "Expenses › Office › Rent\nAssets › Bank › Checking", "$500.00"],
    ["03/10/2026", "", "Client", "Advice", "Assets › Bank › Checking\nIncome › Services › Consulting", "$300.00"],
    ["02/04/2026", "", "Shop", "Paper", "Expenses › Office › Supplies\nLiabilities › Card", "$40.25"],
    ["02/03/2026", "", "Customer", "Sale", "Assets › Bank\nIncome › Sales", "$250.50"],
    ["01/02/2026", "", "Owner", "Opening balance", "Assets › Bank › Checking\nEquity › Opening-Balances", "$1,000.00"]
  ]);
  await expect(page.getByRole("navigation", { name: "Pages" })).toContainText("1 - 5 of 5");
});

test("All dates takes in 2099; the text filter looks in payees, descriptions and accounts", async ({ page }) => {
  const table = await openList(page, "?reportPeriod=all_dates");
  await expect(table.locator("tbody tr")).toHaveCount(6);
  expect((await rowTexts(table))[0].slice(0, 4)).toEqual(["01/15/2099", "", "Shop", "Toner"]);

  await page.getByLabel("Filter by number, payee, description or account").fill("shop");
  await expect(table.locator("tbody tr")).toHaveCount(2);
  await page.getByLabel("Filter by number, payee, description or account").fill("consulting");
  await expect(table.locator("tbody tr")).toHaveCount(1);
  await page.getByLabel("Filter by number, payee, description or account").fill("nothing like it");
  await expect(table.getByText("No transactions in this period.")).toBeVisible();
});

test("a row opens the entry, kept in the address; Escape closes it", async ({ page }) => {
  const table = await openList(page, YEAR_2026);
  await table.getByRole("button", { name: "03/31/2026: open this transaction" }).click();
  const dialog = page.getByRole("dialog", { name: "Transaction" });
  await expect(dialog).toContainText("Landlord");
  await expect(dialog).toContainText("March rent");
  expect(await dialog.locator("tbody tr").evaluateAll((rows) => rows.map((row) => [...row.querySelectorAll("td")].map((cell) => cell.textContent?.trim())))).toEqual([
    ["Expenses › Office › Rent", "$500.00", ""],
    ["Assets › Bank › Checking", "", "$500.00"]
  ]);
  await expect(page).toHaveURL(/txid=[0-9a-f]{64}/);

  await page.reload();
  await expect(page.getByRole("dialog", { name: "Transaction" })).toContainText("March rent");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).not.toHaveURL(/txid=/);
});

test("an entry named in the address outside the range comes from gl-node; an unknown one says so", async ({ page }) => {
  const table = await openList(page, YEAR_2026);
  await table.getByRole("button", { name: "03/31/2026: open this transaction" }).click();
  const txid = new URL(page.url()).searchParams.get("txid");

  await page.goto(`/app/transactions?reportPeriod=custom&from=2025-01-01&to=2025-01-31&txid=${txid}`);
  await expect(page.getByRole("dialog", { name: "Transaction" })).toContainText("March rent");

  await page.goto(`/app/transactions?txid=${"0".repeat(64)}`);
  await expect(page.getByRole("dialog", { name: "Transaction" })).toContainText("This transaction isn't in these books.");
  await page.goto("/app/transactions?txid=not-a-txid");
  await expect(page.getByRole("dialog", { name: "Transaction" })).toContainText("This transaction isn't in these books.");
});

test("on 10,000 entries: All dates opens on its first page in one request, with gl-node's total; Next and Last ask for theirs", { tag: "@large-books" }, async ({ page }) => {
  await seedCompanies(page, [seededCompany("large")]);
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/ledgers/") && request.method() === "POST") requests.push(request.postData() ?? "");
  });
  await page.goto("/app/transactions?reportPeriod=all_dates");
  const pager = page.getByRole("navigation", { name: "Pages" });
  const total = (LARGE_ENTRY_COUNT + 1).toLocaleString("en-US");
  await expect(pager).toContainText(`1 - 100 of ${total}`);
  expect(requests).toHaveLength(1);
  expect(requests[0]).toContain("journalPage");
  const table = page.getByRole("table");
  await expect(table.locator("tbody tr")).toHaveCount(100);
  // Newest first: the books' last days come first.
  expect((await table.locator("tbody tr td:first-child").first().innerText()).trim()).toMatch(/^09\/\d\d\/2026$/);

  // The next page is held back: meanwhile the page shown stays, dimmed and busy, and the pager says the new page.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/ledgers/*/graphql", async (route) => {
    await held;
    await route.continue();
  });
  await pager.getByRole("button", { name: "Next" }).click();
  await expect(pager).toContainText(`101 - 200 of ${total}`);
  await expect(page.locator('[aria-busy="true"]')).toBeVisible();
  await expect(table.locator("tbody tr")).toHaveCount(100);
  release();
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await page.unroute("**/ledgers/*/graphql");

  await pager.getByRole("button", { name: "Last" }).click();
  await expect(pager).toContainText(`10,001 - ${total} of ${total}`);
  await expect(pager.getByRole("button", { name: "Next" })).toBeDisabled();
  // The opening balance, the oldest entry, is the last row of the last page.
  await expect(table.locator("tbody tr")).toHaveCount(1);
  await expect(table.locator("tbody tr").first()).toContainText("Opening balance");
  expect(requests).toHaveLength(3);
  await pager.getByRole("button", { name: "First" }).click();
  await expect(pager).toContainText(`1 - 100 of ${total}`);
});
