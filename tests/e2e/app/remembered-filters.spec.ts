import { expect, test, type Page } from "@playwright/test";

import { bankCompany, connectSandboxBank, fillInbox, mapSandboxAccount } from "@tests/e2e/bank-companies";
import { grantKey, seedCompanies } from "@tests/e2e/companies";
import { seededCompany } from "@tests/e2e/seeded-books";

// Coming back to a page as it was left (docs/parity/app-shell.md): a page's
// filters are in its address, and the tab remembers each page's last one
// for the side menu, the Reports list and the Journal Entry form's way out.
// The small company's entries are in tests/e2e/seeded-books.ts.

const SEARCH = "Filter by number, payee, description or account";

/** Opens a page from the All apps sub menu, showing the menu first if it's hidden (it's remembered either way). */
async function openFromSubMenu(page: Page, label: string): Promise<void> {
  const menu = page.getByRole("navigation", { name: "All apps" });
  await page.getByRole("heading", { level: 1 }).first().waitFor();
  if (!(await menu.isVisible())) await page.getByRole("button", { name: "Show sub menu" }).click();
  await menu.getByRole("link", { name: label, exact: true }).click();
}

test("Transactions comes back with its dates and search: from the Journal Entry form, the side menu and a reload, never with an entry open", async ({ page }) => {
  // A key of its own: gl-node's rate limit counts per key, and this test asks often.
  await seedCompanies(page, [await grantKey(seededCompany("small"), "WRITE", "E2E Remembered")]);
  await page.goto("/app/transactions");
  const table = page.getByRole("table");
  await page.getByLabel("Dates").selectOption("all_dates");
  await page.getByLabel(SEARCH).fill("shop");
  await expect(table.locator("tbody tr")).toHaveCount(2);
  await expect(page).toHaveURL(/\/app\/transactions\?reportPeriod=all_dates&search=shop$/);

  const leftAs = async () => {
    await expect(page).toHaveURL(/\/app\/transactions\?reportPeriod=all_dates&search=shop$/);
    await expect(page.getByLabel("Dates")).toHaveValue("all_dates");
    await expect(page.getByLabel(SEARCH)).toHaveValue("shop");
    await expect(table.locator("tbody tr")).toHaveCount(2);
  };

  // From the list to the form and back.
  await page.getByRole("button", { name: "New transaction" }).click();
  await page.getByRole("menuitem", { name: "Journal entry" }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await leftAs();

  // Elsewhere, then the side menu.
  await openFromSubMenu(page, "Chart of Accounts");
  await expect(page).toHaveURL(/\/app\/chart-of-accounts$/);
  await openFromSubMenu(page, "Transactions");
  await leftAs();

  await page.reload();
  await leftAs();

  // The form opened on its own: its way out goes to the list as it was left.
  await page.goto("/app/journal");
  await page.getByRole("button", { name: "Cancel" }).click();
  await leftAs();

  // An entry open over the list isn't remembered: left while it's open, the list comes back without it.
  await table.locator("tbody tr").first().getByRole("button").first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page).toHaveURL(/txid=/);
  await page.goto("/app/journal");
  await page.getByRole("button", { name: "Cancel" }).click();
  await leftAs();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a page number past the end shows the last page", async ({ page }) => {
  await seedCompanies(page, [await grantKey(seededCompany("small"), "READ", "E2E Remembered past the end")]);
  await page.goto("/app/transactions?reportPeriod=all_dates&page=9");
  await expect(page.getByRole("table").locator("tbody tr")).toHaveCount(6);
  await expect(page.getByRole("navigation", { name: "Pages" })).toContainText("1 - 6 of 6");
  await expect(page).toHaveURL(/\/app\/transactions\?reportPeriod=all_dates$/);
});

test("on 10,000 entries: the list comes back on the page it was left on", { tag: "@large-books" }, async ({ page }) => {
  await seedCompanies(page, [await grantKey(seededCompany("large"), "WRITE", "E2E Remembered large")]);
  await page.goto("/app/transactions?reportPeriod=all_dates");
  const pager = page.getByRole("navigation", { name: "Pages" });
  await expect(pager).toContainText("1 - 100 of");
  await pager.getByRole("button", { name: "Next" }).click();
  await pager.getByRole("button", { name: "Next" }).click();
  await expect(pager).toContainText("201 - 300 of");
  await expect(page).toHaveURL(/\/app\/transactions\?reportPeriod=all_dates&page=3$/);

  await page.getByRole("button", { name: "New transaction" }).click();
  await page.getByRole("menuitem", { name: "Journal entry" }).click();
  await page.getByRole("button", { name: "Close form" }).click();
  await expect(page).toHaveURL(/\/app\/transactions\?reportPeriod=all_dates&page=3$/);
  await expect(pager).toContainText("201 - 300 of");

  // Changed dates go back to the first page (the last 12 months are the default, so the address names none).
  await page.getByLabel("Dates").selectOption("last_12_months");
  await expect(page).toHaveURL(/\/app\/transactions$/);
});

test("Chart of Accounts comes back with its search and type; a register with its dates, for the account last shown", async ({ page }) => {
  await seedCompanies(page, [await grantKey(seededCompany("small"), "READ", "E2E Remembered chart")]);
  await page.goto("/app/chart-of-accounts");
  const table = page.getByRole("table");
  await page.getByLabel("Filter by name").fill("check");
  await expect(page).toHaveURL(/\/app\/chart-of-accounts\?search=check$/);

  await table.getByRole("link", { name: "View register, Checking" }).click();
  await expect(page).toHaveURL(/\/app\/register\?account=Assets%3ABank%3AChecking$/);
  await page.getByLabel("Dates").selectOption("this_month");
  await expect(page).toHaveURL(/account=Assets%3ABank%3AChecking&reportPeriod=this_month$/);

  await openFromSubMenu(page, "Chart of Accounts");
  await expect(page).toHaveURL(/\/app\/chart-of-accounts\?search=check$/);
  await expect(page.getByLabel("Filter by name")).toHaveValue("check");

  // The account last shown comes back with its dates; another opens fresh.
  await table.getByRole("link", { name: "View register, Checking" }).click();
  await expect(page).toHaveURL(/account=Assets%3ABank%3AChecking&reportPeriod=this_month$/);
  await expect(page.getByLabel("Dates")).toHaveValue("this_month");
  await openFromSubMenu(page, "Chart of Accounts");
  await page.getByLabel("Filter by name").fill("");
  await table.getByRole("link", { name: "View register, Card" }).click();
  await expect(page).toHaveURL(/\/app\/register\?account=Liabilities%3ACard$/);

  // The type too (none of these books' accounts has one, so nothing is listed).
  await openFromSubMenu(page, "Chart of Accounts");
  await page.getByLabel("Filter by account type").selectOption("bank");
  await expect(page).toHaveURL(/\/app\/chart-of-accounts\?type=bank$/);
  await openFromSubMenu(page, "Transactions");
  await openFromSubMenu(page, "Chart of Accounts");
  await expect(page).toHaveURL(/\/app\/chart-of-accounts\?type=bank$/);
  await expect(page.getByLabel("Filter by account type")).toHaveValue("bank");
});

test("a report opened from the Reports list or another report's tab comes back with its filters", async ({ page }) => {
  await seedCompanies(page, [await grantKey(seededCompany("small"), "READ", "E2E Remembered reports")]);
  await page.goto("/app/reports/profit-loss");
  await page.getByLabel("Report period").selectOption("all_dates");
  await page.getByLabel("Display columns by").selectOption("months");
  await expect(page).toHaveURL(/reportPeriod=all_dates/);
  await expect(page).toHaveURL(/displayColumnsBy=months/);
  const leftAt = page.url();

  // Trial Balance has other filters: its tab names none, and P&L's tab back opens P&L as it was left.
  await page.getByRole("navigation", { name: "Reports" }).getByRole("link", { name: "Trial Balance" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Trial Balance" })).toBeVisible();
  await page.getByRole("navigation", { name: "Reports" }).getByRole("link", { name: "Profit and Loss" }).click();
  await expect(page).toHaveURL(leftAt);

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Reports" }).click();
  await expect(page).toHaveURL(/\/app\/reports$/);
  await page.getByRole("main").getByRole("link", { name: "Profit and Loss" }).click();
  await expect(page).toHaveURL(leftAt);
  await expect(page.getByLabel("Report period")).toHaveValue("all_dates");
  await expect(page.getByLabel("Display columns by")).toHaveValue("months");
});

test("Bank Transactions comes back with the inbox's tab, search and filters", async ({ page }) => {
  const company = bankCompany("inbox-remembered");
  test.skip(company === null, "Plaid's sandbox credentials aren't in .env (E2E_PLAID_CLIENT_ID, E2E_PLAID_SECRET)");
  if (company === null) return;
  const bank = await connectSandboxBank(company);
  await mapSandboxAccount(company, bank, "Plaid Checking", "Assets:Bank:Checking");
  await fillInbox(company, bank);

  await seedCompanies(page, [company.writer]);
  await page.goto("/app/banking");
  const inbox = page.getByRole("region", { name: "Bank inbox" });
  await inbox.getByLabel("Search by description or payee").fill("air");
  await inbox.getByLabel("Filter by date").selectOption("this_year");
  await inbox.getByLabel("Filter transactions").selectOption("uncategorized");
  await expect(page).toHaveURL(/\/app\/banking\?account=Assets%3ABank%3AChecking&search=air&dates=this_year&category=uncategorized$/);

  await openFromSubMenu(page, "Transactions");
  await openFromSubMenu(page, "Bank Transactions");
  await expect(page).toHaveURL(/\/app\/banking\?account=Assets%3ABank%3AChecking&search=air&dates=this_year&category=uncategorized$/);
  await expect(inbox.getByLabel("Search by description or payee")).toHaveValue("air");
  await expect(inbox.getByLabel("Filter by date")).toHaveValue("this_year");
  await expect(inbox.getByLabel("Filter transactions")).toHaveValue("uncategorized");

  // Another tab keeps the search and the dates.
  await inbox.getByRole("tab", { name: "Posted" }).click();
  await expect(page).toHaveURL(/account=Assets%3ABank%3AChecking&tab=posted&search=air&dates=this_year&category=uncategorized$/);
  await page.reload();
  await expect(inbox.getByRole("tab", { name: "Posted" })).toHaveAttribute("aria-selected", "true");
  await expect(inbox.getByLabel("Search by description or payee")).toHaveValue("air");
});
