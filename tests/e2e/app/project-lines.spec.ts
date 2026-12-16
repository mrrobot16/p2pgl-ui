import { expect, type Page } from "@playwright/test";

import { createCompanyOnNode, grantKey, seedCompanies, test, type TestCompany } from "@tests/e2e/companies";

// Projects part 2 (docs/parity/projects.md): a project on a journal entry's
// lines, adding and editing, and in the transaction's window. Each test has
// a company of its own, with a key that can write.

const ACCOUNTS = ["Assets:Bank:Checking", "Expenses:Materials", "Expenses:Labor", "Income:Sales"];
const PROJECT_KEY = "ui-dim-project";

async function ask(company: TestCompany, query: string, variables: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  const response = await fetch(`${company.nodeUrl}/ledgers/${company.ledgerName}/graphql`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Api-Key": company.key },
    body: JSON.stringify({ query, variables })
  });
  const body = (await response.json()) as { data?: Record<string, unknown>; errors?: unknown[] };
  if (body.errors) throw new Error(JSON.stringify(body.errors));
  return body.data ?? {};
}

async function writableCompany(): Promise<TestCompany> {
  const company = await createCompanyOnNode({ role: "WRITE" });
  for (const name of ACCOUNTS) await ask(company, "mutation($name: String!) { openAccount(name: $name, date: \"2026-01-01\", currencies: [\"USD\"]) }", { name });
  return company;
}

async function addProject(company: TestCompany, identifier: string, name: string, status = "in-progress"): Promise<void> {
  await ask(company, "mutation($identifier: String!, $metadata: [MetadataInput!]!) { writeRecord(type: \"ui-dimension-value\", description: $identifier, metadata: $metadata) { id } }", {
    identifier,
    metadata: [
      { key: "ui-dimension", value: "project" },
      { key: "ui-label", value: name },
      { key: "ui-status", value: status }
    ]
  });
}

type Line = [account: string, number: string, project?: string];

async function write(company: TestCompany, date: string, narration: string, lines: Line[], entryProject: string | null = null): Promise<string> {
  const input = {
    date,
    narration,
    metadata: [{ key: "ui-type", value: "journal" }, ...(entryProject ? [{ key: PROJECT_KEY, value: entryProject }] : [])],
    postings: lines.map(([account, number, project]) => ({ account, amount: { number, currency: "USD" }, metadata: project ? [{ key: PROJECT_KEY, value: project }] : [] }))
  };
  const data = await ask(company, "mutation($input: TransactionInput!) { appendTransaction(input: $input) { txid } }", { input });
  return (data.appendTransaction as { txid: string }).txid;
}

type Written = { narration: string | null; metadata: { key: string; value: string }[]; postings: { account: string; amount: { number: string }; metadata: { key: string; value: string }[] }[] };

/** The entries in the books, oldest first: each as its description and its lines' `[account, amount, project]`. */
async function books(company: TestCompany): Promise<[string | null, [string, string, string][]][]> {
  const data = await ask(company, "{ journal(limit: 100) { narration metadata { key value } postings { account amount { number } metadata { key value } } } }");
  return (data.journal as Written[]).map((entry) => [entry.narration, entry.postings.map((posting): [string, string, string] => [posting.account, posting.amount.number, posting.metadata.find((each) => each.key === PROJECT_KEY)?.value ?? ""])]);
}

async function openForm(page: Page, company: TestCompany, query = ""): Promise<void> {
  await seedCompanies(page, [company]);
  await page.goto(`/app/journal${query}`);
  await expect(page.getByLabel("Line 1 account")).toBeVisible();
}

async function chooseAccount(page: Page, number: number, account: string): Promise<void> {
  const field = page.getByLabel(`Line ${number} account`);
  await field.click();
  await field.fill(account.split(":").at(-1) ?? account);
  await page.getByRole("listbox").getByRole("option", { name: account.split(":").join(" › ") }).click();
}

async function fillLine(page: Page, number: number, account: string, column: "debit" | "credit", amount: string): Promise<void> {
  await chooseAccount(page, number, account);
  await page.getByLabel(`Line ${number} ${column}`).fill(amount);
}

async function chooseProject(page: Page, line: number, name: string): Promise<void> {
  await page.getByLabel(`Line ${line} project`).click();
  await page.getByRole("listbox").getByRole("option", { name, exact: true }).click();
  await expect(page.getByLabel(`Line ${line} project`)).toHaveValue(name);
}

test("no Project column until the company has a project; then an income or expense line's project is saved on its line, the window shows it, and gl-node's report counts it", async ({ page }) => {
  const company = await writableCompany();
  await openForm(page, company);
  await expect(page.getByLabel("Currency", { exact: true })).toHaveValue("USD");
  await expect(page.getByRole("columnheader", { name: "Project" })).toHaveCount(0);

  await addProject(company, "kitchen-remodel", "Kitchen remodel");
  await addProject(company, "garage", "Garage", "completed");
  await page.reload();
  await expect(page.getByRole("columnheader", { name: "Project" })).toBeVisible();
  // The box opens on an income or expense line only: not before the line has an account.
  await expect(page.getByLabel("Line 1 project")).toBeDisabled();
  await expect(page.getByRole("cell").filter({ has: page.getByLabel("Line 1 project") })).toHaveAttribute("title", "A project goes on an income or expense line.");

  await page.getByLabel("Journal date").fill("2026-03-31");
  await page.getByLabel("Memo").fill("Tile");
  await fillLine(page, 1, "Expenses:Materials", "debit", "812.40");
  await expect(page.getByLabel("Line 1 project")).toBeEnabled();
  await expect(page.getByRole("cell").filter({ has: page.getByLabel("Line 1 project") })).not.toHaveAttribute("title");
  // A completed project isn't offered.
  await page.getByLabel("Line 1 project").click();
  expect(await page.getByRole("listbox").getByRole("option").allInnerTexts()).toEqual(["Kitchen remodel"]);
  await page.keyboard.press("Escape");
  await chooseProject(page, 1, "Kitchen remodel");
  // Another income or expense account keeps it; a bank account clears it and greys the box.
  await chooseAccount(page, 1, "Income:Sales");
  await expect(page.getByLabel("Line 1 project")).toHaveValue("Kitchen remodel");
  await chooseAccount(page, 1, "Assets:Bank:Checking");
  await expect(page.getByLabel("Line 1 project")).toHaveValue("");
  await expect(page.getByLabel("Line 1 project")).toBeDisabled();
  await chooseAccount(page, 1, "Expenses:Materials");
  await expect(page.getByLabel("Line 1 project")).toHaveValue("");
  await chooseProject(page, 1, "Kitchen remodel");
  await fillLine(page, 2, "Assets:Bank:Checking", "credit", "812.40");
  await expect(page.getByLabel("Line 2 project")).toBeDisabled();
  await page.getByRole("button", { name: "More save options" }).click();
  await page.getByRole("menuitem", { name: "Save and close" }).click();
  await expect(page.getByText("Journal entry saved")).toBeVisible();
  expect(await books(company)).toEqual([["Tile", [["Expenses:Materials", "812.40", "kitchen-remodel"], ["Assets:Bank:Checking", "-812.40", ""]]]]);

  // gl-node groups the Profit and Loss by the key the line carries.
  const grouped = await ask(company, `{ groupedIncomeStatement(from: "2026-01-01", to: "2026-12-31", groupBy: { key: "${PROJECT_KEY}" }) { groups { value expenses { account } } } }`);
  expect(grouped.groupedIncomeStatement).toEqual({ groups: [{ value: "kitchen-remodel", expenses: [{ account: "Expenses:Materials" }] }] });

  // The window: a Project column, the project by its name.
  await expect(page).toHaveURL(/\/app\/transactions/);
  await page.goto("/app/transactions?reportPeriod=all_dates");
  await page.getByRole("button", { name: "03/31/2026: open this transaction" }).click();
  const window = page.getByRole("dialog", { name: "Transaction" });
  await expect(window.getByRole("columnheader", { name: "Project" })).toBeVisible();
  const rows = window.getByRole("table").getByRole("row");
  expect((await rows.nth(1).getByRole("cell").allInnerTexts()).map((text) => text.trim())).toEqual(["Expenses › Materials", "Kitchen remodel", "$812.40", ""]);
  expect((await rows.nth(2).getByRole("cell").allInnerTexts()).map((text) => text.trim())).toEqual(["Assets › Bank › Checking", "", "", "$812.40"]);
});

test("a line's + Add new makes the project and gives it to the line; Save and Reverse keeps each line in its project", async ({ page }) => {
  const company = await writableCompany();
  await addProject(company, "kitchen-remodel", "Kitchen remodel");
  await openForm(page, company);
  await page.getByLabel("Journal date").fill("2026-03-31");
  await page.getByLabel("Memo").fill("Insulation");
  await fillLine(page, 1, "Expenses:Materials", "debit", "60");
  await fillLine(page, 2, "Expenses:Labor", "debit", "30");
  await fillLine(page, 3, "Assets:Bank:Checking", "credit", "90");

  const field = page.getByLabel("Line 1 project");
  await field.click();
  await field.fill("Attic");
  await page.getByRole("listbox").getByRole("button", { name: '+ Add new "Attic"' }).click();
  const panel = page.getByRole("dialog", { name: "New project" });
  await expect(panel.getByLabel("Project name")).toHaveValue("Attic");
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Attic created")).toBeVisible();
  await expect(field).toHaveValue("Attic");
  // What was typed is still there, and the new project is offered on other lines.
  await expect(page.getByLabel("Line 1 debit")).toHaveValue("60");
  await page.getByLabel("Line 2 project").click();
  expect(await page.getByRole("listbox").getByRole("option").allInnerTexts()).toEqual(["Attic", "Kitchen remodel"]);
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Save and Reverse" }).click();
  const question = page.getByRole("dialog", { name: "Save and Reverse" });
  await question.getByLabel("Reversal date").fill("2026-04-01");
  await question.getByRole("button", { name: "Save and Reverse" }).click();
  await expect(page.getByText("Journal entry saved and reversed")).toBeVisible();
  expect(await books(company)).toEqual([
    ["Insulation", [["Expenses:Materials", "60", "attic"], ["Expenses:Labor", "30", ""], ["Assets:Bank:Checking", "-90", ""]]],
    ['Reversal of "Insulation" of 2026-03-31', [["Expenses:Materials", "-60", "attic"], ["Expenses:Labor", "-30", ""], ["Assets:Bank:Checking", "90", ""]]]
  ]);
});

test("Edit shows each line's project, a completed one too; changed and cleared, it's saved; Reverse carries it; a read key sees it", async ({ page, browser }) => {
  const company = await writableCompany();
  const reader = await grantKey(company, "READ");
  await addProject(company, "kitchen-remodel", "Kitchen remodel");
  await addProject(company, "garage", "Garage", "completed");
  const txid = await write(company, "2026-05-10", "Two jobs", [
    ["Expenses:Materials", "300.00", "garage"],
    ["Expenses:Labor", "200.00", "kitchen-remodel"],
    ["Assets:Bank:Checking", "-500.00"]
  ]);

  await openForm(page, company, `?edit=${txid}`);
  await expect(page.getByLabel("Line 1 project")).toHaveValue("Garage");
  await expect(page.getByLabel("Line 2 project")).toHaveValue("Kitchen remodel");
  await expect(page.getByLabel("Line 3 project")).toHaveValue("");
  await expect(page.getByLabel("Line 3 project")).toBeDisabled();
  // The completed one stays offered here, since a line has it.
  await page.getByLabel("Line 2 project").click();
  expect(await page.getByRole("listbox").getByRole("option").allInnerTexts()).toEqual(["Garage", "Kitchen remodel"]);
  await page.keyboard.press("Escape");

  await chooseProject(page, 1, "Kitchen remodel");
  await page.getByLabel("Line 2 project").fill("");
  await page.getByLabel("Line 2 debit").click();
  await expect(page.getByLabel("Line 2 project")).toHaveValue("");
  await page.getByRole("button", { name: "Save and close" }).click();
  await expect(page.getByText("Changes saved")).toBeVisible();
  expect(await books(company)).toEqual([["Two jobs", [["Expenses:Materials", "300.00", "kitchen-remodel"], ["Expenses:Labor", "200.00", ""], ["Assets:Bank:Checking", "-500.00", ""]]]]);

  // Reverse: the opposite entry, each line in its project.
  const current = ((await ask(company, "{ journal(limit: 1) { txid } }")).journal as { txid: string }[])[0].txid;
  await page.goto(`/app/journal?reverse=${current}`);
  await expect(page.getByLabel("Line 1 credit")).toHaveValue("300");
  await expect(page.getByLabel("Line 1 project")).toHaveValue("Kitchen remodel");
  await expect(page.getByLabel("Line 2 project")).toHaveValue("");

  // A key that only reads: the window names the project.
  const readingContext = await browser.newContext({ baseURL: page.url().split("/app/")[0] });
  const reading = await readingContext.newPage();
  await seedCompanies(reading, [reader]);
  await reading.goto(`/app/transactions?reportPeriod=all_dates&txid=${current}`);
  const window = reading.getByRole("dialog", { name: "Transaction" });
  await expect(window.getByRole("cell", { name: "Kitchen remodel", exact: true })).toBeVisible();
  await readingContext.close();
});

test("a project typed on the entry itself in the .bean shows on its lines, the bank's greyed, and is saved on them", async ({ page }) => {
  const company = await writableCompany();
  await addProject(company, "kitchen-remodel", "Kitchen remodel");
  const txid = await write(company, "2026-06-01", "Whole job", [["Expenses:Materials", "40.00"], ["Assets:Bank:Checking", "-40.00"]], "kitchen-remodel");
  await openForm(page, company, `?edit=${txid}`);
  await expect(page.getByLabel("Line 1 project")).toHaveValue("Kitchen remodel");
  // A line that isn't income or an expense keeps the project it has, and can't be given another.
  await expect(page.getByLabel("Line 2 project")).toHaveValue("Kitchen remodel");
  await expect(page.getByLabel("Line 2 project")).toBeDisabled();
  await page.getByLabel("Line 1 description").fill("Grout");
  await page.getByRole("button", { name: "Save and close" }).click();
  await expect(page.getByText("Changes saved")).toBeVisible();
  expect(await books(company)).toEqual([["Whole job", [["Expenses:Materials", "40.00", "kitchen-remodel"], ["Assets:Bank:Checking", "-40.00", "kitchen-remodel"]]]]);
  const entry = ((await ask(company, "{ journal(limit: 1) { metadata { key } } }")).journal as { metadata: { key: string }[] }[])[0];
  expect(entry.metadata.map((each) => each.key)).not.toContain(PROJECT_KEY);
});
