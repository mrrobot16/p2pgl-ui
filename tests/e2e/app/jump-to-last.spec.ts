import { expect, test, type Locator, type Page } from "@playwright/test";

import { askBank } from "@tests/e2e/bank-companies";
import { createCompanyOnNode, grantKey, seedCompanies, type TestCompany } from "@tests/e2e/companies";

// *Jump to Last* on the chart of accounts (docs/parity/chart-of-accounts.md,
// *Breadcrumb row*): one company for the file, with enough accounts that the
// one jumped to starts below the fold. Each test has its own tab, so its own
// last account.

test.describe.configure({ mode: "default" });

let company: TestCompany;

const EXPENSES = [...Array(40).keys()].map((index) => `Expenses:Cost-${String(index + 1).padStart(2, "0")}`);

async function open(name: string, type: string): Promise<void> {
  await askBank(company, 'mutation($name: String!, $metadata: [MetadataInput!]) { openAccount(name: $name, date: "2026-01-01", currencies: ["USD"], metadata: $metadata) }', {
    name,
    // A detail type too: Edit account asks for one.
    metadata: [
      { key: "ui-type", value: type },
      { key: "ui-detail-type", value: type === "bank" ? "Checking" : "Auto" }
    ]
  });
}

test.beforeAll(async () => {
  company = await createCompanyOnNode({ role: "WRITE" });
  for (const name of ["Assets:Bank", "Assets:Bank:Checking", "Assets:Bank:Savings"]) await open(name, "bank");
  for (const name of [...EXPENSES, "Expenses:Office:Rent"]) await open(name, "expenses");
});

async function openChart(page: Page, key: TestCompany = company): Promise<Locator> {
  await seedCompanies(page, [key]);
  await page.goto("/app/chart-of-accounts");
  const table = page.getByRole("table");
  await expect(table.getByText("Loading…")).toHaveCount(0);
  await expect(table.getByRole("row")).not.toHaveCount(1);
  return table;
}

function accountRow(page: Page, name: string): Locator {
  return page.locator(`tr[data-account="${name}"]`);
}

/** Jump to Last went to `name`: its row in view, focused, lit, and no longer lit after 2 seconds. */
async function jumpedTo(page: Page, name: string): Promise<void> {
  const row = accountRow(page, name);
  await expect(row).toBeInViewport();
  await expect(row).toBeFocused();
  await expect(row).toHaveClass(/color-action-passive-subtle-hover/);
  await expect(row).not.toHaveClass(/color-action-passive-subtle-hover/, { timeout: 4000 });
}

async function jump(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Jump to Last" }).click();
}

test("none yet: the old app's toast", async ({ page }) => {
  await openChart(page);
  await jump(page);
  await expect(page.getByText("No account to jump back to yet")).toBeVisible();
  await expect(page.getByText("Open or edit an account first.")).toBeVisible();
});

test("View register, then back to the chart: a read key's pill goes to it", async ({ page }) => {
  const table = await openChart(page, await grantKey(company, "READ", "Rae Reader"));
  await table.getByRole("link", { name: "View register, Savings" }).click();
  await expect(page).toHaveURL(/\/app\/register\?account=Assets%3ABank%3ASavings/);
  await page.goBack();
  await expect(page.getByRole("table").getByText("Loading…")).toHaveCount(0);
  await page.mouse.wheel(0, 3000);
  await expect(accountRow(page, "Assets:Bank:Savings")).not.toBeInViewport();
  await jump(page);
  await jumpedTo(page, "Assets:Bank:Savings");
});

test("Run report, then back, with the filters hiding it and its parent collapsed: they clear, it opens, and it jumps", async ({ page }) => {
  const table = await openChart(page);
  await table.getByRole("link", { name: "Run report, Rent" }).click();
  await expect(page).toHaveURL(/\/app\/reports\/pl-detail\?account=Expenses%3AOffice%3ARent/);
  await page.goto("/app/chart-of-accounts");
  await expect(table.getByText("Loading…")).toHaveCount(0);
  await table.getByRole("button", { name: "Collapse Office" }).click();
  await expect(accountRow(page, "Expenses:Office:Rent")).toHaveCount(0);
  await page.getByLabel("Filter by name").fill("check");
  await page.getByLabel("Filter by account type").selectOption({ label: "Bank" });
  await jump(page);
  await expect(page.getByLabel("Filter by name")).toHaveValue("");
  await expect(page.getByLabel("Filter by account type")).toHaveValue("");
  await expect(table.getByRole("button", { name: "Collapse Office" })).toBeVisible();
  await jumpedTo(page, "Expenses:Office:Rent");
});

test("Edit saved, and an account just created, here or from another screen's + Add new", async ({ page }) => {
  const table = await openChart(page);
  await table.getByRole("button", { name: "Actions, Cost-38" }).click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  const edit = page.getByRole("dialog", { name: "Edit account" });
  await edit.getByLabel("Description").fill("Jumped to");
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Changes saved")).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await jump(page);
  await jumpedTo(page, "Expenses:Cost-38");

  // Create subaccount, under Checking.
  await table.getByRole("button", { name: "Actions, Checking" }).click();
  await page.getByRole("menuitem", { name: "Create subaccount" }).click();
  const created = page.getByRole("dialog", { name: "New account" });
  await created.getByLabel("Account name*").fill("Payroll");
  await created.getByRole("button", { name: "Save" }).click();
  await expect(accountRow(page, "Assets:Bank:Checking:Payroll")).toBeVisible();
  await page.mouse.wheel(0, 3000);
  await jump(page);
  await jumpedTo(page, "Assets:Bank:Checking:Payroll");

  // The journal entry form's + Add new.
  await page.goto("/app/journal");
  const line = page.getByLabel("Line 1 account");
  await line.click();
  await line.fill("Zebra Costs");
  await page.getByRole("listbox").getByRole("button", { name: '+ Add new "Zebra Costs"' }).click();
  const added = page.getByRole("dialog", { name: "New account" });
  await expect(added.getByLabel("Account name*")).toHaveValue("Zebra Costs");
  const type = added.getByLabel("Account type*", { exact: true });
  await type.click();
  await type.fill("Expenses");
  await added.getByRole("option", { name: "Expenses", exact: true }).click();
  await added.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Zebra-Costs created")).toBeVisible();
  await page.goto("/app/chart-of-accounts");
  await expect(page.getByRole("table").getByText("Loading…")).toHaveCount(0);
  await jump(page);
  await jumpedTo(page, "Expenses:Zebra-Costs");
});

test("made inactive since: it isn't in the chart anymore", async ({ page }) => {
  const table = await openChart(page);
  await open("Expenses:Short-Lived", "expenses");
  await page.reload();
  await expect(table.getByText("Loading…")).toHaveCount(0);
  await table.getByRole("link", { name: "Run report, Short-Lived" }).click();
  await page.goto("/app/chart-of-accounts");
  await expect(table.getByText("Loading…")).toHaveCount(0);
  await table.getByRole("button", { name: "Actions, Short-Lived" }).click();
  await page.getByRole("menuitem", { name: "Make inactive" }).click();
  await page.getByRole("dialog", { name: "Make Short-Lived inactive?" }).getByRole("button", { name: "Make inactive" }).click();
  await expect(page.getByText("Short-Lived is inactive")).toBeVisible();
  await jump(page);
  await expect(page.getByText("That account isn't in the chart anymore.")).toBeVisible();
});
