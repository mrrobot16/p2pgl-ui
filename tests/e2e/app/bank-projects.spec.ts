import { expect, type Locator, type Page } from "@playwright/test";

import { askBank, bankCompany, connectSandboxBank, fillInbox, mapSandboxAccount, type BankCompanyName, type BankTestCompany } from "@tests/e2e/bank-companies";
import { seedCompanies, test, type TestCompany } from "@tests/e2e/companies";

// Projects part 4 (docs/parity/projects.md): a project on a waiting bank
// transaction's category, from its details and in the split window,
// against Plaid's sandbox; each test with a company of its own.

const PROJECT_KEY = "ui-dim-project";
const CHECKING = "Assets:Bank:Checking";
const HINT = "A project goes on an income or expense line.";

type Waiting = { transactionId: string; date: string; payee: string | null; amount: { number: string } };
type Booked = { narration: string | null; links: string[]; postings: { account: string; amount: { number: string }; metadata: { key: string; value: string }[] }[] };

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

/** The company with Plaid Checking's transactions waiting, oldest first as the inbox lists them. */
async function filledInbox(name: BankCompanyName): Promise<{ company: BankTestCompany; waiting: Waiting[] }> {
  const found = bankCompany(name);
  test.skip(found === null, "Plaid's sandbox credentials aren't in .env (E2E_PLAID_CLIENT_ID, E2E_PLAID_SECRET)");
  const company = found as BankTestCompany;
  const bank = await connectSandboxBank(company);
  await mapSandboxAccount(company, bank, "Plaid Checking", CHECKING);
  await fillInbox(company, bank);
  const { bankInbox } = (await askBank(company.writer, "{ bankInbox(first: 1000) { transactions { transactionId date payee amount { number } } } }")) as { bankInbox: { transactions: Waiting[] } };
  return { company, waiting: bankInbox.transactions };
}

async function openInbox(page: Page, company: TestCompany): Promise<Locator> {
  await seedCompanies(page, [company]);
  await page.goto("/app/banking");
  const inbox = page.getByRole("region", { name: "Bank inbox" });
  await expect(inbox).toBeVisible();
  return inbox;
}

/** Types `typed` in a picker and takes the option that starts with what the field then shows (`shown`: an account under a parent has its path). */
async function choose(page: Page, field: Locator, typed: string, shown = typed): Promise<void> {
  await field.click();
  await field.fill(typed);
  await page.getByRole("listbox").getByRole("option", { name: new RegExp(`^${shown}`) }).first().click();
  await expect(field).toHaveValue(shown);
}

function cents(number: string): number {
  return Math.round(Number(number) * 100);
}

/** What the feed booked to Checking: each entry's other lines as `[account, cents, project]`, by the bank transaction it came from. */
async function booked(company: TestCompany): Promise<Map<string, [string, number, string][]>> {
  const { journal } = (await askBank(company, `{ journal(account: "${CHECKING}", limit: 1000) { narration links postings { account amount { number } metadata { key value } } } }`)) as { journal: Booked[] };
  return new Map(
    journal.map((entry) => [
      // gl-node links the entry to its bank transaction.
      (entry.links.find((link) => link.startsWith("plaid-")) ?? "").slice("plaid-".length),
      entry.postings.filter((posting) => posting.account !== CHECKING).map((posting): [string, number, string] => [posting.account, cents(posting.amount.number), posting.metadata.find((each) => each.key === PROJECT_KEY)?.value ?? ""])
    ])
  );
}

test("a row's details give its category a project: greyed until it's income or an expense, kept on reload, booked on the category's line, alone or with others", async ({ page }) => {
  const { company, waiting } = await filledInbox("inbox-project");
  await addProject(company.writer, "kitchen-remodel", "Kitchen remodel");
  await addProject(company.writer, "garage", "Garage", "completed");
  expect(waiting.length).toBeGreaterThanOrEqual(3);
  // The first three rows, as the inbox lists them.
  const [first, second, third] = waiting;
  const inbox = await openInbox(page, company.writer);
  const rows = inbox.locator("tbody tr").filter({ has: page.getByRole("checkbox") });
  await expect(rows).toHaveCount(waiting.length);

  // No category yet: the box is there, greyed, and says why.
  await rows.first().getByRole("button", { expanded: false }).first().click();
  const details = inbox.getByRole("group", { name: /^Details, / });
  const project = details.getByLabel("Project", { exact: true });
  await expect(project).toBeDisabled();
  await expect(details.locator(`[title="${HINT}"]`)).toHaveCount(1);

  await choose(page, details.getByLabel("Category", { exact: true }), "Meals");
  await expect(project).toBeEnabled();
  await expect(details.locator(`[title="${HINT}"]`)).toHaveCount(0);
  // A completed project isn't offered.
  await project.click();
  expect(await page.getByRole("listbox").getByRole("option").allInnerTexts()).toEqual(["Kitchen remodel"]);
  await page.getByRole("listbox").getByRole("option", { name: "Kitchen remodel" }).click();
  await expect(project).toHaveValue("Kitchen remodel");
  // The row says it, details open or not.
  await expect(rows.first()).toContainText("Project: Kitchen remodel");

  // A bank account takes none: cleared and greyed. An expense again: open, empty.
  await choose(page, details.getByLabel("Category", { exact: true }), "Savings", "Bank › Savings");
  await expect(project).toHaveValue("");
  await expect(project).toBeDisabled();
  await expect(rows.first()).not.toContainText("Project:");
  await choose(page, details.getByLabel("Category", { exact: true }), "Office");
  await expect(project).toBeEnabled();
  await choose(page, project, "Kitchen remodel");

  // Kept for the session, as the category is.
  await page.reload();
  await expect(rows.first()).toContainText("Project: Kitchen remodel");
  await rows.first().getByRole("button", { name: /^Post / }).click();
  await expect(page.getByText("Transaction posted")).toBeVisible();
  await expect(rows).toHaveCount(waiting.length - 1);
  const afterOne = await booked(company.writer);
  expect(afterOne.size).toBe(1);
  // One entry of two lines: the bank's, and the category's for the opposite amount, in the project.
  expect(afterOne.get(first.transactionId)).toEqual([["Expenses:Office", -cents(first.amount.number), "kitchen-remodel"]]);

  // Two more together: one with a project, one without.
  const withProject = rows.nth(0);
  await withProject.getByRole("button", { expanded: false }).first().click();
  await choose(page, details.getByLabel("Category", { exact: true }), "Meals");
  await choose(page, details.getByLabel("Project", { exact: true }), "Kitchen remodel");
  await details.getByRole("button", { name: "Close details" }).click();
  const without = rows.nth(1);
  await choose(page, without.getByLabel(/^Category, /), "Office");
  await withProject.getByRole("checkbox").check();
  await without.getByRole("checkbox").check();
  await page.getByRole("region", { name: "Selected transactions" }).getByRole("button", { name: "Post" }).click();
  await expect(page.getByText("2 transactions posted")).toBeVisible();
  const afterThree = await booked(company.writer);
  expect(afterThree.get(second.transactionId)).toEqual([["Expenses:Meals", -cents(second.amount.number), "kitchen-remodel"]]);
  expect(afterThree.get(third.transactionId)).toEqual([["Expenses:Office", -cents(third.amount.number), ""]]);

  // gl-node's report by project counts both of the kitchen's.
  const grouped = (await askBank(company.writer, `{ groupedIncomeStatement(from: "0001-01-01", to: "9999-12-31", groupBy: { key: "${PROJECT_KEY}" }) { groups { value expenses { account } } } }`)).groupedIncomeStatement as { groups: { value: string | null; expenses: { account: string }[] }[] };
  expect(grouped.groups.find((group) => group.value === "kitchen-remodel")?.expenses.map((row) => row.account)).toEqual(["Expenses:Meals", "Expenses:Office"]);

  // The Posted tab names a row's project under its category (part 5).
  await inbox.getByRole("tab", { name: "Posted" }).click();
  const posted = inbox.locator("tbody tr");
  await expect(posted).toHaveCount(3);
  await expect(posted.filter({ hasText: "Project: Kitchen remodel" })).toHaveCount(2);
});

test("the split window has a Project column: the row's project starts the first line, a bank line takes none, + Add new makes one, and each line is booked in its own", async ({ page }) => {
  const { company, waiting } = await filledInbox("inbox-project-split");
  await addProject(company.writer, "kitchen-remodel", "Kitchen remodel");
  await addProject(company.writer, "garage", "Garage");
  const [first] = waiting;
  const total = Math.abs(cents(first.amount.number));
  const inbox = await openInbox(page, company.writer);
  const rows = inbox.locator("tbody tr").filter({ has: page.getByRole("checkbox") });
  await expect(rows).toHaveCount(waiting.length);

  await rows.first().getByRole("button", { expanded: false }).first().click();
  const details = inbox.getByRole("group", { name: /^Details, / });
  await choose(page, details.getByLabel("Category", { exact: true }), "Office");
  await choose(page, details.getByLabel("Project", { exact: true }), "Kitchen remodel");
  await details.getByRole("button", { name: "Split" }).click();
  const window = page.getByRole("dialog", { name: "Split transaction" });
  await expect(window.getByRole("columnheader")).toHaveText(["Category", "Description", "Project", "Amount", ""]);
  await expect(window.getByLabel("Category, line 1")).toHaveValue("Office");
  await expect(window.getByLabel("Project, line 1")).toHaveValue("Kitchen remodel");
  // A line without a category, and one on a bank account, take none.
  await expect(window.getByLabel("Project, line 2")).toBeDisabled();
  // Nothing typed yet: Escape closes at once.
  await page.keyboard.press("Escape");
  await expect(window).toHaveCount(0);

  await details.getByRole("button", { name: "Split" }).click();
  await window.getByLabel("Amount, line 1").fill("1.00");
  await choose(page, window.getByLabel("Category, line 2"), "Meals");
  await window.getByLabel("Amount, line 2").fill("2.00");
  await window.getByRole("button", { name: "Add lines" }).click();
  await expect(window.getByLabel("Amount, line 3")).toHaveValue(((total - 300) / 100).toFixed(2));
  await choose(page, window.getByLabel("Category, line 3"), "Savings", "Bank › Savings");
  await expect(window.getByLabel("Project, line 3")).toBeDisabled();
  await choose(page, window.getByLabel("Project, line 2"), "Garage");

  // + Add new, over the window: the new project goes to the line it was typed on.
  const lineTwo = window.getByLabel("Project, line 2");
  await lineTwo.click();
  await lineTwo.fill("Attic");
  await page.getByRole("listbox").getByRole("button", { name: '+ Add new "Attic"' }).click();
  const panel = page.getByRole("dialog", { name: "New project" });
  await expect(panel.getByLabel("Project name")).toHaveValue("Attic");
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Attic created")).toBeVisible();
  await expect(lineTwo).toHaveValue("Attic");
  await expect(window.getByLabel("Amount, line 2")).toHaveValue("2.00");

  await window.getByRole("button", { name: "Split and post" }).click();
  await expect(page.getByText("Transaction posted")).toBeVisible();
  await expect(rows).toHaveCount(waiting.length - 1);
  const sign = cents(first.amount.number) < 0 ? 1 : -1;
  expect((await booked(company.writer)).get(first.transactionId)).toEqual([
    ["Expenses:Office", sign * 100, "kitchen-remodel"],
    ["Expenses:Meals", sign * 200, "attic"],
    ["Assets:Bank:Savings", sign * (total - 300), ""]
  ]);

  // On the Posted tab the split names each of its lines' projects once.
  await inbox.getByRole("tab", { name: "Posted" }).click();
  await expect(inbox.locator("tbody tr")).toHaveCount(1);
  await expect(inbox.locator("tbody tr")).toContainText("Projects: Kitchen remodel, Attic");
});
