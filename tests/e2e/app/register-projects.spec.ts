import { expect, type Locator, type Page } from "@playwright/test";

import { askBank } from "@tests/e2e/bank-companies";
import { createCompanyOnNode, seedCompanies, test, type TestCompany } from "@tests/e2e/companies";

// Projects part 5 (docs/parity/projects.md): a project in the register's
// own row, adding and editing, and in its split lines. Each test has books
// of its own.

const PROJECT_KEY = "ui-dim-project";
const CHECKING = "Assets:Bank:Checking";
const HINT = "A project goes on an income or expense line.";

type Key = { key: string; value: string };
type Booked = { narration: string | null; metadata: Key[]; postings: { account: string; amount: { number: string }; metadata: Key[] }[] };
type Line = [account: string, number: string, project?: string];

async function books(): Promise<TestCompany> {
  const company = await createCompanyOnNode({ personName: "Ana Admin" });
  for (const [name, type] of [
    [CHECKING, "bank"],
    ["Assets:Bank:Savings", "bank"],
    ["Income:Sales", "income"],
    ["Expenses:Office", "expenses"],
    ["Expenses:Meals", "expenses"]
  ])
    await askBank(company, 'mutation($name: String!, $type: String!) { openAccount(name: $name, date: "2026-01-01", currencies: ["USD"], metadata: [{ key: "ui-type", value: $type }]) }', { name, type });
  return company;
}

async function addProject(company: TestCompany, identifier: string, name: string, status = "in-progress"): Promise<void> {
  await askBank(company, 'mutation($identifier: String!, $metadata: [MetadataInput!]!) { writeRecord(type: "ui-dimension-value", description: $identifier, metadata: $metadata) { id } }', {
    identifier,
    metadata: [
      { key: "ui-dimension", value: "project" },
      { key: "ui-label", value: name },
      { key: "ui-status", value: status }
    ]
  });
}

async function write(company: TestCompany, date: string, narration: string, type: string, lines: Line[], entryProject: string | null = null): Promise<void> {
  const input = {
    date,
    narration,
    metadata: [{ key: "ui-type", value: type }, ...(entryProject ? [{ key: PROJECT_KEY, value: entryProject }] : [])],
    postings: lines.map(([account, number, project]) => ({ account, amount: { number, currency: "USD" }, metadata: project ? [{ key: PROJECT_KEY, value: project }] : [] }))
  };
  await askBank(company, "mutation($input: TransactionInput!) { appendTransaction(input: $input) { txid } }", { input });
}

const projectOf = (metadata: Key[]) => metadata.find((each) => each.key === PROJECT_KEY)?.value ?? "";

/** The entry with this memo as the books hold it now: its own project, and each line's `[account, amount, project]`. */
async function booked(company: TestCompany, narration: string): Promise<{ entry: string; lines: [string, string, string][] }> {
  const journal = (await askBank(company, "{ journal(limit: 100) { narration metadata { key value } postings { account amount { number } metadata { key value } } } }")).journal as Booked[];
  const found = journal.find((each) => each.narration === narration);
  if (!found) throw new Error(`No entry "${narration}" in ${JSON.stringify(journal.map((each) => each.narration))}`);
  return { entry: projectOf(found.metadata), lines: found.postings.map((posting): [string, string, string] => [posting.account, posting.amount.number, projectOf(posting.metadata)]) };
}

async function openRegister(page: Page, company: TestCompany): Promise<Locator> {
  await seedCompanies(page, [company]);
  await page.goto(`/app/register?account=${encodeURIComponent(CHECKING)}`);
  const table = page.getByRole("table").first();
  await expect(table.getByRole("columnheader", { name: "Balance" })).toBeVisible();
  return table;
}

/** Types `typed` in one of the row's pickers and takes the option that starts with it. */
async function choose(table: Locator, label: string, typed: string, shown = typed): Promise<void> {
  const field = table.getByRole("combobox", { name: label, exact: true });
  await field.click();
  await field.fill(typed);
  await table.getByRole("option", { name: new RegExp(`^${shown}`) }).first().click();
  await expect(field).toHaveValue(shown);
}

/** Clicks the row with this text: a key that can edit opens it in place. */
async function openRow(table: Locator, text: string): Promise<void> {
  await table.getByRole("row").filter({ hasText: text }).getByRole("button", { name: /: open this transaction$/ }).click();
}

test("a new row has no Project box until the company has a project; then it follows the account, is saved on that line, and starts each split line", async ({ page }) => {
  const company = await books();
  const table = await openRegister(page, company);
  await page.getByRole("button", { name: "Add check" }).click();
  await expect(table.getByRole("combobox", { name: "Account", exact: true })).toBeVisible();
  await expect(table.getByRole("combobox", { name: "Project", exact: true })).toHaveCount(0);
  await page.keyboard.press("Escape");

  await addProject(company, "kitchen-remodel", "Kitchen remodel");
  await addProject(company, "garage", "Garage", "completed");
  await page.reload();
  await page.getByRole("button", { name: "Add check" }).click();
  const project = table.getByRole("combobox", { name: "Project", exact: true });
  // No account yet: greyed, and it says why.
  await expect(project).toBeDisabled();
  await expect(table.locator(`[title="${HINT}"]`)).toHaveCount(1);
  await table.getByLabel("Date", { exact: true }).fill("2026-03-02");
  await choose(table, "Account", "Office");
  await expect(project).toBeEnabled();
  // A completed project isn't offered.
  await project.click();
  expect(await table.getByRole("option").allInnerTexts()).toEqual(["Kitchen remodel"]);
  await table.getByRole("option", { name: "Kitchen remodel" }).click();
  await expect(project).toHaveValue("Kitchen remodel");
  // A bank account takes none: cleared and greyed. An expense again: open, empty.
  await choose(table, "Account", "Savings", "Bank › Savings");
  await expect(project).toHaveValue("");
  await expect(project).toBeDisabled();
  await choose(table, "Account", "Office");
  await expect(project).toHaveValue("");
  await choose(table, "Project", "Kitchen remodel");
  await table.getByLabel("Memo", { exact: true }).fill("Paint");
  await table.getByLabel("Payment", { exact: true }).fill("80");
  const save = table.getByRole("button", { name: "Save", exact: true });
  await save.click();
  await expect(page.getByText("Check saved")).toBeVisible();
  expect(await booked(company, "Paint")).toEqual({
    entry: "",
    lines: [
      [CHECKING, "-80.00", ""],
      ["Expenses:Office", "80.00", "kitchen-remodel"]
    ]
  });

  // The next row starts without one. A split takes the row's account and project to its first line.
  await expect(project).toHaveValue("");
  await choose(table, "Account", "Meals");
  await choose(table, "Project", "Kitchen remodel");
  await table.getByLabel("Memo", { exact: true }).fill("Crew lunch and nails");
  await table.getByLabel("Payment", { exact: true }).fill("50");
  await table.getByRole("button", { name: "Split into multiple accounts" }).click();
  await expect(project).toHaveCount(0);
  await expect(table.getByRole("columnheader", { name: "Project" })).toBeVisible();
  await expect(table.getByLabel("Category, line 1")).toHaveValue("Meals");
  await expect(table.getByLabel("Project, line 1")).toHaveValue("Kitchen remodel");
  await expect(table.getByLabel("Project, line 2")).toBeDisabled();
  await table.getByLabel("Amount, line 1").fill("30");
  await choose(table, "Category, line 2", "Office");
  await table.getByLabel("Amount, line 2").fill("20");

  // + Add new on a line: the new project goes to that line, and what was typed stays.
  const lineTwo = table.getByLabel("Project, line 2");
  await lineTwo.click();
  await lineTwo.fill("Attic");
  await table.getByRole("button", { name: '+ Add new "Attic"' }).click();
  const panel = page.getByRole("dialog", { name: "New project" });
  await expect(panel.getByLabel("Project name")).toHaveValue("Attic");
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Attic created")).toBeVisible();
  await expect(lineTwo).toHaveValue("Attic");
  await expect(table.getByLabel("Amount, line 2")).toHaveValue("20");
  await save.click();
  // Saved: its row is in the register (the toast's words are the last save's too).
  await expect(table.getByRole("row").filter({ hasText: "Crew lunch and nails" })).toBeVisible();
  expect(await booked(company, "Crew lunch and nails")).toEqual({
    entry: "",
    lines: [
      [CHECKING, "-50.00", ""],
      ["Expenses:Meals", "30.00", "kitchen-remodel"],
      ["Expenses:Office", "20.00", "attic"]
    ]
  });

  // gl-node's report by project counts each line under its own.
  const grouped = (await askBank(company, `{ groupedIncomeStatement(from: "0001-01-01", to: "9999-12-31", groupBy: { key: "${PROJECT_KEY}" }) { groups { value expenses { account } } } }`)).groupedIncomeStatement as { groups: { value: string | null; expenses: { account: string }[] }[] };
  expect(grouped.groups.find((group) => group.value === "kitchen-remodel")?.expenses.map((row) => row.account)).toEqual(["Expenses:Meals", "Expenses:Office"]);
  expect(grouped.groups.find((group) => group.value === "attic")?.expenses.map((row) => row.account)).toEqual(["Expenses:Office"]);
});

test("a row opened to edit shows its line's project, a completed one too; changed, cleared, in a split and from the entry itself, it's saved on the lines", async ({ page }) => {
  const company = await books();
  await addProject(company, "kitchen-remodel", "Kitchen remodel");
  await addProject(company, "garage", "Garage", "completed");
  await write(company, "2026-01-02", "Opening sale", "deposit", [
    [CHECKING, "5000.00"],
    ["Income:Sales", "-5000.00"]
  ]);
  await write(company, "2026-03-02", "Shelving", "check", [
    [CHECKING, "-300.00"],
    ["Expenses:Office", "300.00", "garage"]
  ]);
  await write(company, "2026-03-03", "Two jobs", "expense", [
    [CHECKING, "-500.00"],
    ["Expenses:Office", "300.00", "garage"],
    ["Expenses:Meals", "200.00"]
  ]);
  // As one typed into the .bean: the project on the entry, none on its lines.
  await write(
    company,
    "2026-03-04",
    "Typed in",
    "expense",
    [
      [CHECKING, "-40.00"],
      ["Expenses:Meals", "40.00"]
    ],
    "kitchen-remodel"
  );
  const table = await openRegister(page, company);
  const project = table.getByRole("combobox", { name: "Project", exact: true });
  const save = table.getByRole("button", { name: "Save", exact: true });
  const cancel = table.getByRole("button", { name: "Cancel", exact: true });

  // The completed one shows, and stays offered since the line has it.
  await openRow(table, "Shelving");
  await expect(project).toHaveValue("Garage");
  await project.click();
  expect(await table.getByRole("option").allInnerTexts()).toEqual(["Garage", "Kitchen remodel"]);
  await table.getByRole("option", { name: "Kitchen remodel" }).click();
  await save.click();
  await expect(page.getByText("Changes saved")).toBeVisible();
  // Saved, the row closes: each later save waits for that, the toast's words being the same (and *Save* reads *Saving...* meanwhile).
  await expect(cancel).toHaveCount(0);
  expect((await booked(company, "Shelving")).lines).toEqual([
    [CHECKING, "-300.00", ""],
    ["Expenses:Office", "300.00", "kitchen-remodel"]
  ]);

  // Cleared: the line has none.
  await openRow(table, "Shelving");
  await expect(project).toHaveValue("Kitchen remodel");
  await project.fill("");
  await table.getByLabel("Memo", { exact: true }).click();
  await expect(project).toHaveValue("");
  await save.click();
  await expect(cancel).toHaveCount(0);
  expect((await booked(company, "Shelving")).lines[1]).toEqual(["Expenses:Office", "300.00", ""]);

  // A split: each line's own, in the lines' Project column.
  await openRow(table, "Two jobs");
  await expect(project).toHaveCount(0);
  await expect(table.getByLabel("Project, line 1")).toHaveValue("Garage");
  await expect(table.getByLabel("Project, line 2")).toHaveValue("");
  await choose(table, "Project, line 2", "Kitchen remodel");
  await save.click();
  await expect(cancel).toHaveCount(0);
  expect((await booked(company, "Two jobs")).lines).toEqual([
    [CHECKING, "-500.00", ""],
    ["Expenses:Office", "300.00", "garage"],
    ["Expenses:Meals", "200.00", "kitchen-remodel"]
  ]);

  // The entry's own project shows on its line; saved, each line says its own and the entry's key is gone.
  await openRow(table, "Typed in");
  await expect(project).toHaveValue("Kitchen remodel");
  await table.getByLabel("Memo", { exact: true }).fill("Typed in, then edited");
  await save.click();
  await expect(cancel).toHaveCount(0);
  expect(await booked(company, "Typed in, then edited")).toEqual({
    entry: "",
    lines: [
      [CHECKING, "-40.00", "kitchen-remodel"],
      ["Expenses:Meals", "40.00", "kitchen-remodel"]
    ]
  });
});
