import { expect, type Locator, type Page } from "@playwright/test";

import { createCompanyOnNode, grantKey, seedCompanies, test, type TestCompany } from "@tests/e2e/companies";

// Projects part 3 (docs/parity/projects.md): Profit and Loss by Project, and
// the Projects page's figures and links into it, on a company of its own
// whose figures are worked by hand.

const PROJECT_KEY = "ui-dim-project";

async function ask(company: TestCompany, query: string, variables: Record<string, unknown> = {}): Promise<void> {
  const response = await fetch(`${company.nodeUrl}/ledgers/${company.ledgerName}/graphql`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Api-Key": company.key },
    body: JSON.stringify({ query, variables })
  });
  const body = (await response.json()) as { errors?: unknown[] };
  if (body.errors) throw new Error(`gl-node refused: ${JSON.stringify(body.errors)}`);
}

async function addProject(company: TestCompany, identifier: string, name: string, status = "in-progress"): Promise<void> {
  await ask(company, 'mutation($identifier: String!, $metadata: [MetadataInput!]!) { writeRecord(type: "ui-dimension-value", description: $identifier, metadata: $metadata) { id } }', {
    identifier,
    metadata: [
      { key: "ui-dimension", value: "project" },
      { key: "ui-label", value: name },
      { key: "ui-status", value: status }
    ]
  });
}

type Line = readonly [account: string, number: string, project?: string];

async function append(company: TestCompany, date: string, narration: string, lines: readonly Line[], entryProject: string | null = null): Promise<void> {
  const input = {
    date,
    narration,
    metadata: entryProject ? [{ key: PROJECT_KEY, value: entryProject }] : [],
    postings: lines.map(([account, number, project]) => ({ account, amount: { number, currency: "USD" }, metadata: project ? [{ key: PROJECT_KEY, value: project }] : [] }))
  };
  await ask(company, "mutation($input: TransactionInput!) { appendTransaction(input: $input) { txid } }", { input });
}

const BANK = "Assets:Bank:Checking";
const ACCOUNTS = [BANK, "Income:Sales", "Income:Interest", "Expenses:Materials", "Expenses:Labor", "Expenses:Permits", "Expenses:Tools", "Expenses:Travel", "Expenses:Fuel", "Expenses:Rent"];

/**
 * Three projects: *Kitchen remodel*, *Garage* (completed) and *Attic* (no
 * line), and the id `P-104` typed on a line with no project behind it.
 * 2026: the kitchen takes $5,000 of sales and seven expense accounts
 * ($812.40 of materials, $200 of labor, and $150 of sundries, $50 of it
 * rent); the garage $300 of labor, by its entry's project; P-104 $12 of
 * materials; with no project, $2.50 of interest and $700 of rent.
 * 2025: the garage, $75 of materials.
 */
async function projectBooks(): Promise<TestCompany> {
  const company = await createCompanyOnNode({ personName: "Ana Admin" });
  for (const name of ACCOUNTS) await ask(company, 'mutation($name: String!) { openAccount(name: $name, date: "2025-01-01", currencies: ["USD"]) }', { name });
  await addProject(company, "kitchen-remodel", "Kitchen remodel");
  await addProject(company, "garage", "Garage", "completed");
  await addProject(company, "attic", "Attic", "not-started");
  await append(company, "2025-06-01", "Old shelving", [["Expenses:Materials", "75.00", "garage"], [BANK, "-75.00"]]);
  await append(company, "2026-01-10", "Deposit", [[BANK, "5000.00"], ["Income:Sales", "-5000.00", "kitchen-remodel"]]);
  await append(company, "2026-02-01", "Tile", [["Expenses:Materials", "812.40", "kitchen-remodel"], [BANK, "-812.40"]]);
  // The entry is the garage's; one line says the kitchen.
  await append(company, "2026-02-05", "Crew", [["Expenses:Labor", "300.00"], ["Expenses:Labor", "200.00", "kitchen-remodel"], [BANK, "-500.00"]], "garage");
  await append(company, "2026-03-01", "Interest", [[BANK, "2.50"], ["Income:Interest", "-2.50"]]);
  await append(company, "2026-03-02", "Office rent", [["Expenses:Rent", "700.00"], [BANK, "-700.00"]]);
  await append(company, "2026-03-03", "Sundries", [
    ["Expenses:Permits", "10.00", "kitchen-remodel"],
    ["Expenses:Tools", "20.00", "kitchen-remodel"],
    ["Expenses:Travel", "30.00", "kitchen-remodel"],
    ["Expenses:Fuel", "40.00", "kitchen-remodel"],
    ["Expenses:Rent", "50.00", "kitchen-remodel"],
    [BANK, "-150.00"]
  ]);
  await append(company, "2026-03-04", "Odd job", [["Expenses:Materials", "12.00", "P-104"], [BANK, "-12.00"]]);
  return company;
}

const YEAR = "reportPeriod=custom&from=2026-01-01&to=2026-12-31";

const YEAR_ROWS = [
  ["Account", "Garage", "Kitchen remodel", "P-104", "No project", "Total"],
  ["Income", "", "", "", "", ""],
  ["Interest", "", "", "", "$2.50", "$2.50"],
  ["Sales", "", "$5,000.00", "", "", "$5,000.00"],
  ["Total for Income", "0.00", "$5,000.00", "0.00", "$2.50", "$5,002.50"],
  ["Gross Profit", "0.00", "$5,000.00", "0.00", "$2.50", "$5,002.50"],
  ["Expenses", "", "", "", "", ""],
  ["Fuel", "", "$40.00", "", "", "$40.00"],
  ["Labor", "$300.00", "$200.00", "", "", "$500.00"],
  ["Materials", "", "$812.40", "$12.00", "", "$824.40"],
  ["Permits", "", "$10.00", "", "", "$10.00"],
  ["Rent", "", "$50.00", "", "$700.00", "$750.00"],
  ["Tools", "", "$20.00", "", "", "$20.00"],
  ["Travel", "", "$30.00", "", "", "$30.00"],
  ["Total for Expenses", "$300.00", "$1,162.40", "$12.00", "$700.00", "$2,174.40"],
  ["Net Operating Income", "-$300.00", "$3,837.60", "-$12.00", "-$697.50", "$2,828.10"],
  ["Net Income", "-$300.00", "$3,837.60", "-$12.00", "-$697.50", "$2,828.10"]
];

/** A table's rows as text, a cell each. */
async function rows(table: Locator): Promise<string[][]> {
  const found = await table.getByRole("row").all();
  return Promise.all(found.map(async (row) => (await row.locator("th, td").allInnerTexts()).map((text) => text.trim())));
}

async function openByProject(page: Page, query: string): Promise<Locator> {
  await page.goto(`/app/reports/by-project?${query}`);
  const table = page.getByRole("table");
  await expect(table.getByRole("cell", { name: "Net Income", exact: true })).toBeVisible();
  return table;
}

function countRequests(page: Page): string[] {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/graphql")) requests.push(request.postData() ?? "");
  });
  return requests;
}

// In order, in one worker: one company for the file (a node has ports for 100).
test.describe.configure({ mode: "default" });

let company: TestCompany;
let reader: TestCompany;

test.beforeAll(async () => {
  company = await projectBooks();
  reader = await grantKey(company, "READ");
});

test("a year by project: a column each by name, No project and Total, every figure as worked by hand, from one request", async ({ page }) => {
  await seedCompanies(page, [reader]);
  const requests = countRequests(page);
  const table = await openByProject(page, YEAR);
  expect(await rows(table)).toEqual(YEAR_ROWS);
  expect(requests.filter((body) => body.includes("groupedIncomeStatement"))).toHaveLength(1);
  expect(requests.filter((body) => body.includes("records("))).toHaveLength(1);

  const region = page.getByRole("region", { name: "By Project" });
  await expect(region.getByRole("heading", { level: 2, name: "Profit and Loss by Project" })).toBeVisible();
  await expect(region.getByText("January 1-December 31, 2026")).toBeVisible();
  await expect(page).toHaveTitle(/By Project/);
  await expect(page.getByRole("note")).toHaveCount(0);
  // The report is listed with the others, last.
  await expect(page.getByRole("navigation", { name: "Reports" }).getByRole("link").last()).toHaveText("By Project");
  // Every project by name, whatever its status or lines, then the id with none behind it.
  expect(await page.getByLabel("Project", { exact: true }).getByRole("option").allInnerTexts()).toEqual(["All projects", "Attic", "Garage", "Kitchen remodel", "P-104"]);
});

test("one project: its column alone, kept in the address; another period; a project with nothing says so", async ({ page }) => {
  await seedCompanies(page, [reader]);
  const requests = countRequests(page);
  const table = await openByProject(page, YEAR);
  await page.getByLabel("Project", { exact: true }).selectOption("Garage");
  await expect(page).toHaveURL(/[?&]project=garage$/);
  await expect.poll(() => rows(table)).toEqual([
    ["Account", "Garage"],
    ["Income", ""],
    ["Total for Income", "0.00"],
    ["Gross Profit", "0.00"],
    ["Expenses", ""],
    ["Labor", "$300.00"],
    ["Total for Expenses", "$300.00"],
    ["Net Operating Income", "-$300.00"],
    ["Net Income", "-$300.00"]
  ]);
  // Choosing among the answer's columns asks nothing again.
  expect(requests.filter((body) => body.includes("groupedIncomeStatement"))).toHaveLength(1);

  await page.reload();
  await expect(page.getByLabel("Project", { exact: true })).toHaveValue("garage");
  await expect(page.getByRole("table").getByRole("columnheader")).toHaveText(["Account", "Garage"]);

  // All dates: last year's shelving too.
  await page.getByLabel("Report period").selectOption("All dates");
  await expect(page.getByRole("table").getByRole("row").filter({ hasText: "Total for Expenses" }).getByRole("cell").last()).toHaveText("$375.00");
  await expect(page).toHaveURL(/reportPeriod=all_dates&project=garage$/);

  await page.getByLabel("Project", { exact: true }).selectOption("Attic");
  await expect(page.getByText("No income or expenses for Attic in this period.")).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);

  // The tabs carry the period to another report, not the project.
  await page.getByRole("navigation", { name: "Reports" }).getByRole("link", { name: "Profit and Loss" }).click();
  await expect(page).toHaveURL(/\/app\/reports\/profit-loss\?reportPeriod=all_dates$/);
});

test("a figure opens the lines behind it: a project's own, the entry's project, those with none, and Total's all", async ({ page }) => {
  await seedCompanies(page, [reader]);
  const requests = countRequests(page);
  const table = await openByProject(page, YEAR);

  // The kitchen's expenses: seven accounts, asked in one request gl-node accepts.
  await table.getByRole("button", { name: "$200.00: entries for Labor, Kitchen remodel", exact: true }).click();
  const trail = page.getByRole("navigation", { name: "Drill-down" });
  await expect(trail).toContainText("By Project");
  await expect(trail).toContainText("Expenses, Kitchen remodel");
  const labor = page.getByRole("region", { name: "Expenses › Labor" });
  // The crew's entry is the garage's; only its kitchen line shows.
  await expect.poll(() => rows(labor.getByRole("table"))).toEqual([
    ["Date", "Description", "Ref #", "Amount"],
    ["02/05/2026", "Crew", "—", "$200.00"],
    ["Total", "$200.00"]
  ]);
  // The office's rent has no project.
  expect(await rows(page.getByRole("region", { name: "Expenses › Rent" }).getByRole("table"))).toEqual([
    ["Date", "Description", "Ref #", "Amount"],
    ["03/03/2026", "Sundries", "—", "$50.00"],
    ["Total", "$50.00"]
  ]);
  await expect(page.getByRole("region", { name: /^Expenses › / })).toHaveCount(7);
  await expect(page.getByText("Total Expenses")).toBeVisible();
  const drills = requests.filter((body) => body.includes("ProjectDrillDownEntries"));
  expect(drills).toHaveLength(1);
  expect(drills[0].match(/field\d+: journal\(/g)).toHaveLength(7);

  // The garage's: the line that says nothing of its own counts under its entry's project.
  await page.getByRole("button", { name: "Back to Summary" }).click();
  await table.getByRole("button", { name: "$300.00: entries for Labor, Garage", exact: true }).click();
  await expect.poll(() => rows(page.getByRole("region", { name: "Expenses › Labor" }).getByRole("table"))).toEqual([
    ["Date", "Description", "Ref #", "Amount"],
    ["02/05/2026", "Crew", "—", "$300.00"],
    ["Total", "$300.00"]
  ]);

  // No project: the office's rent, not the kitchen's.
  await page.getByRole("button", { name: "Back to Summary" }).click();
  await table.getByRole("button", { name: "$700.00: entries for Rent, No project", exact: true }).click();
  await expect(trail).toContainText("Expenses, No project");
  await expect.poll(() => rows(page.getByRole("region", { name: "Expenses › Rent" }).getByRole("table"))).toEqual([
    ["Date", "Description", "Ref #", "Amount"],
    ["03/02/2026", "Office rent", "—", "$700.00"],
    ["Total", "$700.00"]
  ]);

  // Total: every line, whatever its project.
  await page.getByRole("button", { name: "Back to Summary" }).click();
  await table.getByRole("button", { name: "$750.00: entries for Rent, Total", exact: true }).click();
  await expect.poll(() => rows(page.getByRole("region", { name: "Expenses › Rent" }).getByRole("table"))).toEqual([
    ["Date", "Description", "Ref #", "Amount"],
    ["03/03/2026", "Sundries", "—", "$50.00"],
    ["03/02/2026", "Office rent", "—", "$700.00"],
    ["Total", "$750.00"]
  ]);
});

test("the Projects page: each project's income, expenses and profit from a second request, for the period chosen; a name opens the report on it", async ({ page }) => {
  await seedCompanies(page, [reader]);
  const requests = countRequests(page);
  await page.goto("/app/projects");
  const table = page.getByRole("table");
  await expect(table.getByRole("columnheader")).toHaveText(["Name", "Status", "Income", "Expenses", "Profit"]);
  // All dates: last year's shelving is in the garage's.
  await expect.poll(() => rows(table)).toEqual([
    ["Name", "Status", "Income", "Expenses", "Profit"],
    ["Attic", "Not started", "0.00", "0.00", "0.00"],
    ["Garage", "Completed", "0.00", "$375.00", "-$375.00"],
    ["Kitchen remodel", "In progress", "$5,000.00", "$1,162.40", "$3,837.60"]
  ]);
  await expect(page.getByLabel("Report period")).toHaveValue("all_dates");
  // The names' request and the figures', and no other.
  expect(requests.filter((body) => body.includes("records("))).toHaveLength(1);
  expect(requests.filter((body) => body.includes("ProjectFigures"))).toHaveLength(1);
  expect(requests).toHaveLength(2);

  await page.getByLabel("From", { exact: true }).fill("2026-01-01");
  await page.getByLabel("To", { exact: true }).fill("2026-12-31");
  await expect(table.getByRole("row").filter({ hasText: "Garage" }).getByRole("cell").nth(3)).toHaveText("$300.00");
  await expect(page).toHaveURL(/\/app\/projects\?reportPeriod=custom&from=2026-01-01&to=2026-12-31$/);
  // The names aren't asked for again.
  expect(requests.filter((body) => body.includes("records("))).toHaveLength(1);

  // From after To: the names stay, the figures go, and the page says why.
  await page.getByLabel("To", { exact: true }).fill("2025-12-31");
  await expect(page.getByRole("alert").filter({ hasText: "From is after To." })).toBeVisible();
  await expect(table.getByRole("row").filter({ hasText: "Garage" }).getByRole("cell").nth(3)).toHaveText("");
  await page.getByLabel("To", { exact: true }).fill("2026-12-31");
  await expect(table.getByRole("row").filter({ hasText: "Garage" }).getByRole("cell").nth(3)).toHaveText("$300.00");

  await page.getByRole("link", { name: "Garage: Profit and Loss by Project" }).click();
  await expect(page).toHaveURL(/\/app\/reports\/by-project\?reportPeriod=custom&from=2026-01-01&to=2026-12-31&project=garage$/);
  await expect(page.getByRole("table").getByRole("columnheader")).toHaveText(["Account", "Garage"]);
  await expect(page.getByRole("table").getByRole("row").filter({ hasText: "Net Income" }).getByRole("cell").last()).toHaveText("-$300.00");
});
