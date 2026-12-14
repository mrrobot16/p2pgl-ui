import { expect, type Locator, type Page } from "@playwright/test";

import { createCompanyOnNode, grantKey, seedCompanies, test, type TestCompany } from "@tests/e2e/companies";


// The chart of accounts' changes (docs/parity/chart-of-accounts.md, step
// 14), each test on a company of its own: New account with its type,
// opening balance and currencies; Edit; Create subaccount; Make inactive;
// the type columns and filter; a read key's chart.

type NodeAccount = { name: string; openedOn: string; closedOn: string | null; currencies: string[]; metadata: { key: string; value: string }[] };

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

async function nodeAccount(company: TestCompany, name: string): Promise<NodeAccount | undefined> {
  const data = await ask(company, "{ accounts { name openedOn closedOn currencies metadata { key value } } }");
  return (data.accounts as NodeAccount[]).find((account) => account.name === name);
}

async function openChart(page: Page, company: TestCompany): Promise<Locator> {
  await seedCompanies(page, [company]);
  await page.goto("/app/chart-of-accounts");
  await expect(page.getByRole("heading", { level: 1, name: "Chart of accounts" })).toBeVisible();
  const table = page.getByRole("table");
  await expect(table.getByText("Loading…")).toHaveCount(0);
  return table;
}

/** Chooses an option of one of the kit's selects, by the field's label, inside a panel. */
async function choose(panel: Locator, label: string, option: string): Promise<void> {
  const field = panel.getByLabel(label, { exact: true });
  await field.click();
  await field.fill(option);
  // The chart's own type filter has the same option names: the panel's list only.
  await panel.getByRole("option", { name: option, exact: true }).click();
}

async function newAccount(page: Page, values: { name: string; type: string; detailType?: string; opening?: string; asOf?: string }): Promise<Locator> {
  await page.getByRole("button", { name: "New account" }).click();
  const panel = page.getByRole("dialog", { name: "New account" });
  await panel.getByLabel("Account name*").fill(values.name);
  await choose(panel, "Account type*", values.type);
  if (values.detailType) await choose(panel, "Detail type*", values.detailType);
  if (values.asOf) await panel.getByLabel("As of").fill(values.asOf);
  if (values.opening) await panel.getByLabel("Opening balance", { exact: true }).fill(values.opening);
  return panel;
}

function row(table: Locator, label: string): Locator {
  return table.getByRole("row").filter({ has: table.page().getByText(label, { exact: true }) });
}

test("New account: its full name from what's typed, its type in metadata; an expense account opens on January 1, 1970, with no As of", async ({ page }) => {
  const company = await createCompanyOnNode();
  const table = await openChart(page, company);
  const panel = await newAccount(page, { name: "Office Supplies", type: "Expenses", detailType: "Supplies & Materials" });
  await expect(panel.getByText("Full name: Expenses:Office-Supplies")).toBeVisible();
  // As of comes only with a balance sheet account's opening balance: any entry, however old, can use this one.
  await expect(panel.getByLabel("As of")).toHaveCount(0);
  await expect(panel.getByText(/^We'll start tracking from/)).toHaveCount(0);
  // The preview: the statement it lands on, the new one marked.
  await expect(panel.getByRole("region", { name: "New account preview" })).toContainText("Profit and Loss");
  // An expense account takes no opening balance.
  await expect(panel.getByLabel("Opening balance", { exact: true })).toHaveCount(0);
  await expect(panel.getByLabel("USD")).toBeChecked();
  await panel.getByLabel("Description").fill("Paper and toner");
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Office Supplies created")).toBeVisible();

  await expect.poll(async () => (await row(table, "Office Supplies").getByRole("cell").allInnerTexts()).slice(0, 4).map((text) => text.trim().replace(/\s+/g, " "))).toEqual(["Office Supplies", "Expenses P&L", "Supplies & Materials", "USD"]);
  const opened = await nodeAccount(company, "Expenses:Office-Supplies");
  expect(opened?.openedOn).toBe("1970-01-01");
  expect(opened?.currencies).toEqual(["USD"]);
  expect(Object.fromEntries((opened?.metadata ?? []).map((entry) => [entry.key, entry.value]))).toMatchObject({
    "ui-type": "expenses",
    "ui-detail-type": "Supplies & Materials",
    "ui-description": "Paper and toner"
  });
  expect(opened?.metadata.find((entry) => entry.key === "ui-id")?.value).toMatch(/^[0-9a-f-]{36}$/);

  // The same name again is refused; so is one with no letters or digits.
  const again = await newAccount(page, { name: "office supplies", type: "Expenses" });
  await again.getByRole("button", { name: "Save" }).click();
  await expect(again.getByText("There's already an account named office supplies under Expenses.")).toBeVisible();
  await again.getByLabel("Account name*").fill("&&");
  await again.getByRole("button", { name: "Save" }).click();
  await expect(again.getByText("Use letters or digits in the name.")).toBeVisible();
});

test("an opening balance is booked against Opening Balance Equity; Any currency and another currency", async ({ page }) => {
  const company = await createCompanyOnNode();
  const table = await openChart(page, company);
  const panel = await newAccount(page, { name: "Main", type: "Bank", detailType: "Checking", opening: "1250.00", asOf: "2026-01-01" });
  await expect(panel.getByText("We'll start tracking from 01/01/2026 onwards.")).toBeVisible();
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Main created")).toBeVisible();
  await expect(row(table, "Main").getByRole("cell").nth(4)).toHaveText("$1,250.00");
  await expect(row(table, "Opening Balances").getByRole("cell").nth(4)).toHaveText("$1,250.00");
  const entries = (await ask(company, '{ journal(account: "Assets:Main") { date narration } }')).journal as { date: string; narration: string }[];
  expect(entries).toEqual([{ date: "2026-01-01", narration: "Opening balance" }]);

  // A card's opening balance is what's owed: shown positive, stored as a credit.
  const card = await newAccount(page, { name: "Visa", type: "Credit Card", opening: "40.25", asOf: "2026-01-01" });
  await card.getByRole("button", { name: "Save" }).click();
  await expect(row(table, "Visa").getByRole("cell").nth(4)).toHaveText("$40.25");

  const travel = await newAccount(page, { name: "Travel", type: "Expenses" });
  await travel.getByLabel("Another currency").fill("cad");
  await travel.getByRole("button", { name: "Add", exact: true }).click();
  await expect(travel.getByLabel("CAD")).toBeChecked();
  await travel.getByRole("button", { name: "Save" }).click();
  await expect(row(table, "Travel").getByRole("cell").nth(3)).toHaveText("CAD, USD");

  const anything = await newAccount(page, { name: "Anything", type: "Other Expense" });
  await anything.getByLabel("Any currency").check();
  await expect(anything.getByLabel("USD")).toBeDisabled();
  await anything.getByRole("button", { name: "Save" }).click();
  await expect(row(table, "Anything").getByRole("cell").nth(3)).toHaveText("Any");
  expect((await nodeAccount(company, "Expenses:Anything"))?.currencies).toEqual([]);
});

test("Edit changes the detail type and description, within the type's root; the name shown, never the one in the books", async ({ page }) => {
  const company = await createCompanyOnNode();
  await ask(company, 'mutation { openAccount(name: "Assets:Cash", date: "2026-01-01", currencies: ["USD"]) }');
  const table = await openChart(page, company);
  // Made outside the app: no type yet.
  expect((await row(table, "Cash").getByRole("cell").allInnerTexts()).slice(1, 3).map((text) => text.trim().replace(/\s+/g, " "))).toEqual(["Set type BAL", ""]);

  await table.getByRole("button", { name: "Set type, Cash" }).click();
  const panel = page.getByRole("dialog", { name: "Edit account" });
  await expect(panel.getByLabel("Account name*")).toHaveValue("Cash");
  await expect(panel.getByText("In the books as Assets:Cash. A new name shows on every screen; the books keep this one.")).toBeVisible();
  await panel.getByLabel("Account type*", { exact: true }).click();
  // Only Asset types: Cash is under Assets.
  await expect(panel.getByRole("option", { name: "Credit Card", exact: true })).toHaveCount(0);
  await panel.getByRole("option", { name: "Bank", exact: true }).click();
  await choose(panel, "Detail type*", "Cash on hand");
  await panel.getByLabel("Description").fill("The till");
  await panel.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Changes saved")).toBeVisible();
  // Read once the list has its new answer.
  await expect.poll(async () => (await row(table, "Cash").getByRole("cell").allInnerTexts()).slice(1, 3).map((text) => text.trim().replace(/\s+/g, " "))).toEqual(["Bank BAL", "Cash on hand"]);
  expect(Object.fromEntries(((await nodeAccount(company, "Assets:Cash"))?.metadata ?? []).map((entry) => [entry.key, entry.value]))).toMatchObject({ "ui-type": "bank", "ui-description": "The till" });

  // The type filter: only Bank accounts, with the rows above them.
  await page.getByLabel("Filter by account type").selectOption({ label: "Credit Card" });
  await expect(row(table, "Cash")).toHaveCount(0);
  await page.getByLabel("Filter by account type").selectOption({ label: "Bank" });
  await expect(row(table, "Cash")).toBeVisible();
});

test("Create subaccount, and Make inactive: refused while it holds money or has open subaccounts", async ({ page }) => {
  const company = await createCompanyOnNode();
  const table = await openChart(page, company);
  const bank = await newAccount(page, { name: "Main", type: "Bank", opening: "10.00", asOf: "2026-01-01" });
  await bank.getByRole("button", { name: "Save" }).click();
  await expect(row(table, "Main")).toBeVisible();

  await table.getByRole("button", { name: "Actions, Main" }).click();
  await page.getByRole("menuitem", { name: "Create subaccount" }).click();
  const sub = page.getByRole("dialog", { name: "New account" });
  await expect(sub.getByLabel("Make this a subaccount")).toBeChecked();
  await sub.getByLabel("Account name*").fill("Petty Cash");
  await expect(sub.getByText("Full name: Assets:Main:Petty-Cash")).toBeVisible();
  await sub.getByRole("button", { name: "Save" }).click();
  await expect(row(table, "Petty Cash")).toBeVisible();
  expect((await row(table, "Petty Cash").getByRole("cell").allInnerTexts())[1].trim().replace(/\s+/g, " ")).toBe("Bank BAL");

  await table.getByRole("button", { name: "Actions, Main" }).click();
  await page.getByRole("menuitem", { name: "Make inactive" }).click();
  await expect(page.getByText("Main still holds $10.00. Move it to another account first.")).toBeVisible();

  await table.getByRole("button", { name: "Actions, Petty Cash" }).click();
  await page.getByRole("menuitem", { name: "Make inactive" }).click();
  const confirm = page.getByRole("dialog", { name: "Make Petty Cash inactive?" });
  await expect(confirm).toContainText("It closes today and leaves the chart. Its entries stay in the books.");
  await confirm.getByRole("button", { name: "Make inactive" }).click();
  await expect(page.getByText("Petty Cash is inactive")).toBeVisible();
  await expect(row(table, "Petty Cash")).toHaveCount(0);
  expect((await nodeAccount(company, "Assets:Main:Petty-Cash"))?.closedOn).not.toBeNull();
  // A name once used is never used again under the same parent, closed or not.
  await table.getByRole("button", { name: "Actions, Main" }).click();
  await page.getByRole("menuitem", { name: "Create subaccount" }).click();
  await sub.getByLabel("Account name*").fill("Petty Cash");
  await sub.getByRole("button", { name: "Save" }).click();
  await expect(sub.getByText("There's already an account named Petty Cash under Main.")).toBeVisible();
});

test("a read key sees the chart with its types and View register, but no New account and no row menu", async ({ page }) => {
  const company = await createCompanyOnNode();
  await ask(company, 'mutation { openAccount(name: "Assets:Cash", date: "2026-01-01", currencies: ["USD"], metadata: [{ key: "ui-type", value: "bank" }]) }');
  const table = await openChart(page, await grantKey(company, "READ", "Rae Reader"));
  await expect(row(table, "Cash")).toBeVisible();
  await expect(page.getByRole("button", { name: "New account" })).toHaveCount(0);
  // Reading a register needs no write key; changing an account does.
  await expect(table.getByRole("link", { name: "View register, Cash" })).toBeVisible();
  await expect(table.getByRole("button", { name: "Actions, Cash" })).toHaveCount(0);
  expect((await row(table, "Cash").getByRole("cell").allInnerTexts())[1].trim().replace(/\s+/g, " ")).toBe("Bank BAL");
});
