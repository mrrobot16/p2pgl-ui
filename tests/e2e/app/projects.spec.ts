import { expect, type Page } from "@playwright/test";

import { createCompanyOnNode, grantKey, seedCompanies, test, type TestCompany } from "@tests/e2e/companies";

// Accounting › Projects (docs/parity/projects.md, part 1): the list and its
// panel, kept as the UI's own records in the company's books.

async function ask(company: TestCompany, query: string, variables: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  const response = await fetch(`${company.nodeUrl}/ledgers/${company.ledgerName}/graphql`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Api-Key": company.key },
    body: JSON.stringify({ query, variables })
  });
  const answer = (await response.json()) as { data?: Record<string, unknown>; errors?: unknown[] };
  if (!answer.data || answer.errors) throw new Error(`gl-node refused: ${JSON.stringify(answer.errors ?? answer)}`);
  return answer.data;
}

type WrittenRecord = { description: string; metadata: { key: string; value: string }[] };

/** The records of a type, each as its id and its `ui-` values. */
async function written(company: TestCompany, type: string): Promise<[string, Record<string, string>][]> {
  const { records } = await ask(company, "query($type: String!) { records(type: $type) { description metadata { key value } } }", { type });
  return (records as WrittenRecord[]).map((record) => [record.description, Object.fromEntries(record.metadata.filter((entry) => entry.key.startsWith("ui-")).map((entry) => [entry.key, entry.value]))]);
}

async function openProjects(page: Page, company: TestCompany, query = ""): Promise<void> {
  await seedCompanies(page, [company]);
  await page.goto(`/app/projects${query}`);
  await expect(page.getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();
}

async function addProject(page: Page, name: string, status?: string): Promise<void> {
  await page.getByRole("button", { name: "New project" }).click();
  const panel = page.getByRole("dialog", { name: "New project" });
  await panel.getByLabel("Project name").fill(name);
  if (status) {
    await panel.getByLabel("Status").click();
    await panel.getByRole("option", { name: status }).click();
  }
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(`${name} created`)).toBeVisible();
  await expect(panel).toBeHidden();
}

/** The rows shown: each project's name and status. */
async function rows(page: Page): Promise<string[][]> {
  const cells = await page.getByRole("row").filter({ has: page.getByRole("cell") }).all();
  return Promise.all(cells.map(async (row) => (await row.getByRole("cell").allInnerTexts()).slice(0, 2).map((text) => text.trim())));
}

test("from the menu: add projects, see what the books keep, rename one and finish it", async ({ page }) => {
  const company = await createCompanyOnNode({ role: "WRITE" });
  await seedCompanies(page, [company]);
  await page.goto("/app/transactions");
  await page.getByRole("button", { name: "Show sub menu" }).click();
  await page.getByRole("link", { name: "Projects", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/projects$/);
  await expect(page.getByText("No projects yet.")).toBeVisible();

  await page.getByRole("button", { name: "New project" }).click();
  const panel = page.getByRole("dialog", { name: "New project" });
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(panel.getByText("Enter a name.")).toBeVisible();
  await panel.getByLabel("Project name").fill("Kitchen remodel");
  await expect(panel.getByText("Enter a name.")).toHaveCount(0);
  await expect(panel.getByText("In the books as kitchen-remodel.")).toBeVisible();
  await panel.getByLabel("Project name").press("Enter");
  await expect(page.getByText("Kitchen remodel created")).toBeVisible();
  await addProject(page, "Attic", "Not started");
  await expect.poll(() => rows(page)).toEqual([
    ["Attic", "Not started"],
    ["Kitchen remodel", "In progress"]
  ]);
  // What the dimension is, once, with the first.
  expect(await written(company, "ui-dimension")).toEqual([["project", { "ui-label": "Project", "ui-level": "line" }]]);
  expect(await written(company, "ui-dimension-value")).toEqual([
    ["kitchen-remodel", { "ui-dimension": "project", "ui-label": "Kitchen remodel", "ui-status": "in-progress" }],
    ["attic", { "ui-dimension": "project", "ui-label": "Attic", "ui-status": "not-started" }]
  ]);

  // A name that's taken, then a new one and a new status: only what changed is written, under the same id.
  await page.getByRole("button", { name: "Edit Kitchen remodel" }).click();
  const editing = page.getByRole("dialog", { name: "Edit project" });
  await editing.getByLabel("Project name").fill("ATTIC");
  await editing.getByRole("button", { name: "Save changes" }).click();
  await expect(editing.getByText("There's already a project with that name.")).toBeVisible();
  await editing.getByLabel("Project name").fill("Kitchen, phase 1");
  await editing.getByLabel("Status").click();
  await editing.getByRole("option", { name: "Completed" }).click();
  await editing.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Changes saved")).toBeVisible();
  await expect.poll(() => rows(page)).toEqual([
    ["Attic", "Not started"],
    ["Kitchen, phase 1", "Completed"]
  ]);
  expect((await written(company, "ui-dimension-value")).at(-1)).toEqual(["kitchen-remodel", { "ui-dimension": "project", "ui-label": "Kitchen, phase 1", "ui-status": "completed" }]);

  // Saving with nothing changed writes nothing; the first name's id is taken, so a new project with it is numbered.
  await page.getByRole("button", { name: "Edit Attic" }).click();
  await editing.getByRole("button", { name: "Save changes" }).click();
  await expect(editing).toBeHidden();
  expect(await written(company, "ui-dimension-value")).toHaveLength(3);
  await addProject(page, "Kitchen remodel");
  expect((await written(company, "ui-dimension-value")).at(-1)?.[0]).toBe("kitchen-remodel-2");
  expect(await written(company, "ui-dimension")).toHaveLength(1);
});

test("the filters, kept in the address; a key that reads sees the list and changes nothing; one request", async ({ page }) => {
  const company = await createCompanyOnNode();
  const reader = await grantKey(company, "READ");
  const write = "mutation($identifier: String!, $metadata: [MetadataInput!]!) { writeRecord(type: \"ui-dimension-value\", description: $identifier, metadata: $metadata) { id } }";
  const projects: [string, string, string][] = [
    ["garage", "Garage", "completed"],
    ["garden", "Garden", "in-progress"],
    ["roof", "Roof", "in-progress"]
  ];
  for (const [identifier, name, status] of projects) {
    await ask(company, write, { identifier, metadata: [{ key: "ui-dimension", value: "project" }, { key: "ui-label", value: name }, { key: "ui-status", value: status }] });
  }
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().includes("/ledgers/")) requests.push(request.postData() ?? "");
  });
  await openProjects(page, reader);
  await expect.poll(() => rows(page)).toHaveLength(3);
  expect(requests.filter((body) => body.includes("records("))).toHaveLength(1);
  await expect(page.getByRole("button", { name: "New project" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Edit Garden" })).toHaveCount(0);
  await expect(page.getByRole("columnheader", { name: "Action" })).toHaveCount(0);

  await page.getByLabel("Filter by name").fill("gar");
  await page.getByLabel("Status", { exact: true }).selectOption("In progress");
  await expect.poll(() => rows(page)).toEqual([["Garden", "In progress"]]);
  await page.reload();
  await expect(page.getByLabel("Filter by name")).toHaveValue("gar");
  await expect.poll(() => rows(page)).toEqual([["Garden", "In progress"]]);
  await page.getByLabel("Filter by name").fill("pool");
  await expect(page.getByText("No projects match.")).toBeVisible();
});
