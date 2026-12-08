import { expect, test, type Locator } from "@playwright/test";

import { grantKey, seedCompanies } from "@tests/e2e/companies";
import { seededCompany } from "@tests/e2e/seeded-books";

// Every column of a statement from one request (docs/parity/reports.md,
// Columns from one request): gl-node takes 120 periods, so 119 and Total.

/** A row's cells as text, found by its first cell. */
async function rowCells(table: Locator, label: string): Promise<string[]> {
  const row = table.getByRole("row").filter({ has: table.page().getByRole("cell", { name: label, exact: true }) });
  await expect(row).toHaveCount(1);
  return (await row.getByRole("cell").allInnerTexts()).map((text) => text.trim());
}

test("fourteen columns come from one request, as one field", async ({ page }) => {
  await seedCompanies(page, [seededCompany("small")]);
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/ledgers/") && request.method() === "POST") requests.push(request.postData() ?? "");
  });
  await page.goto("/app/reports/profit-loss?reportPeriod=custom&from=2026-01-01&to=2026-03-31&displayColumnsBy=weeks");
  const table = page.getByRole("table");
  await expect(table.getByRole("cell", { name: "Net Income", exact: true })).toBeVisible();
  const headers = await table.getByRole("columnheader").allInnerTexts();
  expect(headers).toHaveLength(15);
  expect([headers[1], headers[13], headers[14]]).toEqual(["Jan 1", "Mar 26", "Total"]);
  expect((await rowCells(table, "Net Income")).at(-1)).toBe("$10.25");
  expect(requests.map((body) => body.match(/incomeStatements\(/g)?.length)).toEqual([1]);
  expect((JSON.parse(requests[0]) as { variables: { periods: unknown[] } }).variables.periods).toHaveLength(14);
});

test("a range past 119 columns shows the first 119 and says so; Total covers the whole range", async ({ page }) => {
  // A key of its own: gl-node's rate limit counts per key.
  await seedCompanies(page, [await grantKey(seededCompany("small"), "READ", "E2E Column limit")]);
  const threeYearsByWeeks = "reportPeriod=custom&from=2024-01-01&to=2026-12-31&displayColumnsBy=weeks";
  await page.goto(`/app/reports/profit-loss?${threeYearsByWeeks}`);
  const table = page.getByRole("table");
  const note = page.getByRole("note");
  await expect(note).toHaveText("Showing the first 119 of 157 weeks. Total covers the whole range. Choose a shorter period to see every week.");
  await expect(table.getByRole("columnheader")).toHaveCount(121);
  // The last column is gl-node's net for the three years, not the weeks shown added up.
  expect((await rowCells(table, "Net Income")).at(-1)).toBe("$10.25");

  // Drilled into, one column shows, so the note goes.
  await table.getByRole("button", { name: "$250.50: entries for Sales, Total" }).click();
  await expect(page.getByRole("button", { name: "Back to Summary" })).toBeVisible();
  await expect(note).toHaveCount(0);

  await page.goto(`/app/reports/balance-sheet?${threeYearsByWeeks}`);
  await expect(note).toHaveText("Showing the first 119 of 157 weeks. Choose a shorter period to see every week.");
  await expect(table.getByRole("columnheader")).toHaveCount(120);

  // Wider columns that all fit: no note.
  await page.getByLabel("Display columns by").selectOption("months");
  await expect(table.getByRole("columnheader")).toHaveCount(37);
  await expect(note).toHaveCount(0);
});

test("on 10,000 entries, the most columns gl-node takes come in one request", { tag: "@large-books" }, async ({ page }) => {
  await seedCompanies(page, [seededCompany("large")]);
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/ledgers/") && request.method() === "POST") requests.push(request.url());
  });
  await page.goto("/app/reports/profit-loss?reportPeriod=custom&from=2024-01-01&to=2026-12-31&displayColumnsBy=weeks");
  await expect(page.getByRole("table").getByRole("columnheader")).toHaveCount(121);
  expect(requests).toHaveLength(1);
});
