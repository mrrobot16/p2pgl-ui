import { expect, type Locator, type Page } from "@playwright/test";

import { askBank } from "@tests/e2e/bank-companies";
import { createCompanyOnNode, grantKey, seedCompanies, test, type TestCompany } from "@tests/e2e/companies";

// Account names shown as typed (docs/parity/chart-of-accounts.md, *Names
// shown*): one company for the file. Accounts made outside the app have no
// name typed and show their Beancount part with hyphens as spaces; New
// account keeps the name typed in `ui-name`; Edit renames by it alone, and
// every screen shows the new name while the books keep theirs.

test.describe.configure({ mode: "default" });

let company: TestCompany;

const usd = (number: string) => ({ number, currency: "USD" });

async function open(name: string, type: string, detailType: string, typed: string | null = null): Promise<void> {
  const metadata = [
    { key: "ui-type", value: type },
    { key: "ui-detail-type", value: detailType },
    ...(typed === null ? [] : [{ key: "ui-name", value: typed }])
  ];
  await askBank(company, 'mutation($name: String!, $metadata: [MetadataInput!]) { openAccount(name: $name, date: "2026-01-01", currencies: ["USD"], metadata: $metadata) }', { name, metadata });
}

async function nodeMetadata(name: string): Promise<Record<string, string>> {
  const data = await askBank(company, "{ accounts { name metadata { key value } } }");
  const account = (data.accounts as { name: string; metadata: { key: string; value: string }[] }[]).find((each) => each.name === name);
  return Object.fromEntries((account?.metadata ?? []).map((entry) => [entry.key, entry.value]));
}

test.beforeAll(async () => {
  company = await createCompanyOnNode({ role: "WRITE" });
  await open("Assets:Bank:Checking", "bank", "Checking");
  // Made outside the app: no name typed.
  await open("Expenses:Office-Supplies", "expenses", "Office/General Administrative Expenses");
  await open("Expenses:Rent-Main", "expenses", "Rent or Lease of Buildings", "Office Rent");
  await askBank(company, "mutation($input: TransactionInput!) { appendTransaction(input: $input) { txid } }", {
    input: {
      date: "2026-02-01",
      payee: "Paper Shop",
      narration: "Toner",
      postings: [
        { account: "Expenses:Office-Supplies", amount: usd("50.00") },
        { account: "Assets:Bank:Checking", amount: usd("-50.00") }
      ]
    }
  });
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

/** Chooses an option of one of the kit's selects, by the field's label, inside a panel. */
async function choose(panel: Locator, label: string, option: string): Promise<void> {
  const field = panel.getByLabel(label, { exact: true });
  await field.click();
  await field.fill(option);
  await panel.getByRole("option", { name: option, exact: true }).click();
}

test("an account made outside the app shows its Beancount part with hyphens as spaces; the tooltip has the Beancount name", async ({ page }) => {
  const table = await openChart(page);
  const supplies = accountRow(page, "Expenses:Office-Supplies");
  await expect(supplies.getByText("Office Supplies", { exact: true })).toBeVisible();
  await expect(supplies.getByText("Office Supplies", { exact: true })).toHaveAttribute("title", "Expenses:Office-Supplies");
  await expect(accountRow(page, "Expenses:Rent-Main").getByText("Office Rent", { exact: true })).toBeVisible();
  // The search matches either name.
  await page.getByLabel("Filter by name").fill("rent-main");
  await expect(accountRow(page, "Expenses:Rent-Main")).toBeVisible();
  await expect(accountRow(page, "Expenses:Office-Supplies")).toHaveCount(0);
  await page.getByLabel("Filter by name").fill("office rent");
  await expect(accountRow(page, "Expenses:Rent-Main")).toBeVisible();
  await expect(table.getByRole("button", { name: "Actions, Office Rent" })).toBeVisible();
});

test("New account keeps the name as typed: in ui-name, in the chart, the preview and the toast; the Beancount name under it", async ({ page }) => {
  await openChart(page);
  await page.getByRole("button", { name: "New account" }).click();
  const panel = page.getByRole("dialog", { name: "New account" });
  await panel.getByLabel("Account name*").fill("  Café & Snacks ");
  await choose(panel, "Account type*", "Expenses");
  await choose(panel, "Detail type*", "Entertainment Meals");
  await expect(panel.getByText("Full name: Expenses:Cafe-Snacks")).toBeVisible();
  await expect(panel.getByRole("region", { name: "New account preview" })).toContainText("Café & Snacks");
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Café & Snacks created")).toBeVisible();
  await expect(accountRow(page, "Expenses:Cafe-Snacks").getByText("Café & Snacks", { exact: true })).toBeVisible();
  expect(await nodeMetadata("Expenses:Cafe-Snacks")).toMatchObject({ "ui-name": "Café & Snacks", "ui-type": "expenses" });
});

test("the refusals: no name, a colon, a name shown under the same parent, a name in the books", async ({ page }) => {
  await openChart(page);
  await page.getByRole("button", { name: "New account" }).click();
  const panel = page.getByRole("dialog", { name: "New account" });
  await choose(panel, "Account type*", "Expenses");
  await choose(panel, "Detail type*", "Entertainment Meals");
  const save = panel.getByRole("button", { name: "Save" });
  await save.click();
  await expect(panel.getByText("Enter the account's name.")).toBeVisible();
  await panel.getByLabel("Account name*").fill("Rent: Main");
  await save.click();
  await expect(panel.getByText("An account's name can't contain a colon.")).toBeVisible();
  await panel.getByLabel("Account name*").fill("office rent");
  await save.click();
  await expect(panel.getByText("There's already an account named office rent under Expenses.")).toBeVisible();
  // Shown as Office Rent, but in the books as Expenses:Rent-Main.
  await panel.getByLabel("Account name*").fill("Rent Main");
  await save.click();
  await expect(panel.getByText("There's already an account in the books as Expenses:Rent-Main.")).toBeVisible();
  expect(await nodeMetadata("Expenses:Rent-Main")).toMatchObject({ "ui-name": "Office Rent" });
});

test("a rename: only ui-name changes, and the register, the transaction, the report and the pickers show the new name", async ({ page }) => {
  const table = await openChart(page);
  await table.getByRole("button", { name: "Actions, Office Supplies" }).click();
  await page.getByRole("menuitem", { name: "Edit", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Edit account" });
  const name = panel.getByLabel("Account name*");
  await expect(name).toHaveValue("Office Supplies");
  await expect(panel.getByText("In the books as Expenses:Office-Supplies. A new name shows on every screen; the books keep this one.")).toBeVisible();
  await name.fill("Office & Supplies");
  await panel.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Changes saved")).toBeVisible();
  await expect(accountRow(page, "Expenses:Office-Supplies").getByText("Office & Supplies", { exact: true })).toBeVisible();
  expect(await nodeMetadata("Expenses:Office-Supplies")).toMatchObject({ "ui-name": "Office & Supplies" });

  // The register: the other account by its path as shown, and the transaction's lines.
  await page.goto(`/app/register?account=${encodeURIComponent("Assets:Bank:Checking")}`);
  const register = page.getByRole("table");
  await expect(register.getByText("Expenses › Office & Supplies", { exact: true })).toBeVisible();
  // A key that can edit opens the row in place (docs/parity/editing.md, part 3).
  await register.getByText("Toner").click();
  await expect(register.getByRole("combobox", { name: "Account" })).toHaveValue("Office & Supplies");
  await register.getByRole("button", { name: "Cancel", exact: true }).click();

  // The Profit and Loss.
  await page.goto("/app/reports/profit-loss?reportPeriod=all_dates");
  await expect(page.getByRole("row").filter({ hasText: "Office & Supplies" }).first()).toBeVisible();

  // A picker matches either name and shows the new one.
  await page.goto("/app/journal");
  const field = page.getByLabel("Line 1 account");
  await field.click();
  await field.fill("office-supplies");
  await expect(page.getByRole("listbox").getByRole("option", { name: "Expenses › Office & Supplies" })).toBeVisible();
  await field.fill("office &");
  await page.getByRole("listbox").getByRole("option", { name: "Expenses › Office & Supplies" }).click();
  await expect(field).toHaveValue("Expenses › Office & Supplies");
});

test("a read key sees the names as typed, and no way to change them", async ({ page }) => {
  const table = await openChart(page, await grantKey(company, "READ", "Rae Reader"));
  await expect(accountRow(page, "Expenses:Rent-Main").getByText("Office Rent", { exact: true })).toBeVisible();
  await expect(table.getByRole("button", { name: /^Actions, / })).toHaveCount(0);
  await table.getByRole("link", { name: "View register, Checking" }).click();
  await expect(page.getByRole("table").getByText(/^Expenses › Office (&|) ?Supplies$/)).toBeVisible();
});
