import { expect, type Page } from "@playwright/test";

import { createCompanyOnNode, seedCompanies, test, type TestCompany } from "@tests/e2e/companies";
import { seededCompany } from "@tests/e2e/seeded-books";

// The Journal Entry form writes to gl-node, so each test has a company of
// its own with a key that can write, and opens the accounts it posts to.

const ACCOUNTS = ["Assets:Bank:Checking", "Expenses:Office:Rent", "Expenses:Office:Supplies"];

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

/** gl-node's own entries in the company, as `[date, narration, [[account, number]…]]`. */
async function entries(company: TestCompany): Promise<[string, string | null, [string, string][]][]> {
  const data = await ask(company, "{ journal(limit: 100) { date narration postings { account amount { number currency } } } }");
  return (data.journal as { date: string; narration: string | null; postings: { account: string; amount: { number: string } }[] }[]).map((entry) => [
    entry.date,
    entry.narration,
    entry.postings.map((posting): [string, string] => [posting.account, posting.amount.number])
  ]);
}

/** Each entry's keys the UI wrote, oldest first: its `ui-ref` ("" without), and whether it has a `ui-id` and `ui-type` `journal`. */
async function entryKeys(company: TestCompany): Promise<{ reference: string; hasId: boolean; type: string }[]> {
  const data = await ask(company, "{ journal(limit: 100) { metadata { key value } } }");
  return (data.journal as { metadata: { key: string; value: string }[] }[]).map(({ metadata }) => {
    const value = (key: string) => metadata.find((entry) => entry.key === key)?.value ?? "";
    return { reference: value("ui-ref"), hasId: /^[0-9a-f-]{36}$/.test(value("ui-id")), type: value("ui-type") };
  });
}

async function openForm(page: Page, company: TestCompany): Promise<void> {
  await seedCompanies(page, [company]);
  await page.goto("/app/journal");
  await expect(page.getByRole("dialog", { name: "Journal Entry" })).toBeVisible();
  await expect(page.getByLabel("Currency", { exact: true })).toHaveValue("USD");
}

async function fillLine(page: Page, number: number, account: string, column: "debit" | "credit", amount: string): Promise<void> {
  const field = page.getByLabel(`Line ${number} account`);
  await field.click();
  await field.fill(account.split(":").at(-1) ?? account);
  await page.getByRole("listbox").getByRole("option", { name: account.split(":").join(" › ") }).click();
  await page.getByLabel(`Line ${number} ${column}`).fill(amount);
}

test("New transaction opens the form; a balanced entry is written to gl-node, and the list shows it", async ({ page }) => {
  const company = await writableCompany();
  await seedCompanies(page, [company]);
  await page.goto("/app/transactions");
  await page.getByRole("button", { name: "New transaction" }).click();
  await page.getByRole("menuitem", { name: "Journal entry" }).click();
  await expect(page).toHaveURL(/\/app\/journal$/);
  await expect(page.getByLabel("Currency", { exact: true })).toHaveValue("USD");

  await page.getByLabel("Journal date").fill("2026-03-31");
  await fillLine(page, 1, "Expenses:Office:Rent", "debit", "500");
  await fillLine(page, 2, "Assets:Bank:Checking", "credit", "500.00");
  await expect(page.getByTestId("debit-total")).toHaveText("$500.00");
  await expect(page.getByTestId("credit-total")).toHaveText("$500.00");
  await page.getByLabel("Memo").fill("March rent");
  await page.getByRole("button", { name: "More save options" }).click();
  // The footer is pinned to the bottom of the screen: its menu opens above it, all of it in view.
  await expect(page.getByRole("menuitem", { name: "Save and close" })).toBeInViewport({ ratio: 1 });
  await page.getByRole("menuitem", { name: "Save and close" }).click();

  await expect(page.getByText("Journal entry saved")).toBeVisible();
  await expect(page).toHaveURL(/\/app\/transactions$/);
  expect(await entries(company)).toEqual([["2026-03-31", "March rent", [["Expenses:Office:Rent", "500"], ["Assets:Bank:Checking", "-500.00"]]]]);
  await expect(page.getByRole("table")).toContainText("March rent");
});

test("Save and new empties the form and offers the next number; the same entry again is a second entry", async ({ page }) => {
  const company = await writableCompany();
  await openForm(page, company);
  await expect(page.getByLabel("Journal no.")).toHaveValue("");
  await page.getByLabel("Journal no.").fill("7");
  await expect(page.getByRole("dialog", { name: "Journal Entry #7" })).toBeVisible();
  for (const number of ["7", "8"]) {
    await expect(page.getByLabel("Journal no.")).toHaveValue(number);
    await page.getByLabel("Journal date").fill("2026-02-04");
    await fillLine(page, 1, "Expenses:Office:Supplies", "debit", "40.25");
    await fillLine(page, 2, "Assets:Bank:Checking", "credit", "40.25");
    await page.getByLabel("Memo").fill("Paper");
    await page.getByRole("button", { name: "Save and new" }).click();
    await expect(page.getByText("Journal entry saved").last()).toBeVisible();
    await expect(page.getByLabel("Line 1 debit")).toHaveValue("");
    await expect(page.getByLabel("Memo")).toHaveValue("");
  }
  await expect(page.getByLabel("Journal no.")).toHaveValue("9");
  // The same date, lines and memo twice: two entries, as QuickBooks keeps them, each with its own ui-id.
  expect(await entries(company)).toHaveLength(2);
  expect(await entryKeys(company)).toEqual([
    { reference: "7", hasId: true, type: "journal" },
    { reference: "8", hasId: true, type: "journal" }
  ]);
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(page.getByLabel("Journal no.")).toHaveValue("");
  await expect(page.getByRole("dialog", { name: "Journal Entry", exact: true })).toBeVisible();
});

test("Save and Reverse writes the entry and its reversal on the date asked", async ({ page }) => {
  const company = await writableCompany();
  await openForm(page, company);
  await page.getByLabel("Journal date").fill("2026-03-31");
  await fillLine(page, 1, "Expenses:Office:Rent", "debit", "500");
  await fillLine(page, 2, "Assets:Bank:Checking", "credit", "500");
  await page.getByLabel("Memo").fill("Accrued rent");
  await page.getByLabel("Journal no.").fill("7");
  await page.getByRole("button", { name: "Save and Reverse" }).click();
  const dialog = page.getByRole("dialog", { name: "Save and Reverse" });
  await expect(dialog.getByLabel("Reversal date")).toHaveValue("2026-04-01");
  // A reversal date before the entry's gets a note; saving would still work.
  const note = dialog.getByText("Dated before the entry it reverses (03/31/2026).");
  await expect(note).toHaveCount(0);
  await dialog.getByLabel("Reversal date").fill("2026-03-15");
  await expect(note).toBeVisible();
  await dialog.getByLabel("Reversal date").fill("2026-04-01");
  await expect(note).toHaveCount(0);
  await dialog.getByRole("button", { name: "Save and Reverse" }).click();
  await expect(page.getByText("Journal entry saved and reversed")).toBeVisible();
  expect(await entries(company)).toEqual([
    ["2026-03-31", "Accrued rent", [["Expenses:Office:Rent", "500"], ["Assets:Bank:Checking", "-500"]]],
    ["2026-04-01", 'Reversal of "Accrued rent" of 2026-03-31', [["Expenses:Office:Rent", "-500"], ["Assets:Bank:Checking", "500"]]]
  ]);
  expect(await entryKeys(company)).toEqual([
    { reference: "7", hasId: true, type: "journal" },
    { reference: "7-R", hasId: true, type: "journal" }
  ]);
});

test("a key that can only read has no New transaction, and the form's address says it can't open it", async ({ page }) => {
  await seedCompanies(page, [seededCompany("small")]);
  await page.goto("/app/transactions");
  await expect(page.getByRole("heading", { level: 1, name: "Transactions" })).toBeVisible();
  await expect(page.getByRole("button", { name: "New transaction" })).toHaveCount(0);

  await page.goto("/app/journal");
  await expect(page.getByText("Your key can't open this page.")).toBeVisible();
  await page.getByRole("link", { name: "Go to Bank Transactions" }).or(page.getByRole("link", { name: "Go to Chart of Accounts" })).click();
  await expect(page).toHaveURL(/\/app\/(banking|chart-of-accounts)$/);
});

test("a line's + Add new opens New account with the name typed, and the new account is that line's", async ({ page }) => {
  const company = await writableCompany();
  await openForm(page, company);
  const field = page.getByLabel("Line 1 account");
  await field.click();
  await field.fill("Coffee");
  // A name that's no account is offered as it was typed.
  await page.getByRole("listbox").getByRole("button", { name: '+ Add new "Coffee"' }).click();

  const panel = page.getByRole("dialog", { name: "New account" });
  await expect(panel.getByLabel("Account name*")).toHaveValue("Coffee");
  // No type chosen: a journal line can be any account.
  await expect(panel.getByLabel("Account type*", { exact: true })).toHaveValue("");
  const type = panel.getByLabel("Account type*", { exact: true });
  await type.click();
  await type.fill("Expenses");
  await panel.getByRole("option", { name: "Expenses", exact: true }).click();
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Coffee created")).toBeVisible();
  await expect(panel).toHaveCount(0);
  // Back on the form, where it was: the line has the new account.
  await expect(page.getByRole("dialog", { name: "Journal Entry" })).toBeVisible();
  await expect(field).toHaveValue("Expenses › Coffee");

  // With it, the entry is written as any other.
  await page.getByLabel("Line 1 debit").fill("12.00");
  await fillLine(page, 2, "Assets:Bank:Checking", "credit", "12.00");
  await page.getByRole("button", { name: "Save and new" }).click();
  await expect(page.getByText("Journal entry saved")).toBeVisible();
  await expect.poll(async () => (await entries(company)).map(([, , postings]) => postings)).toContainEqual([
    ["Expenses:Coffee", "12.00"],
    ["Assets:Bank:Checking", "-12.00"]
  ]);
});

// Tests that never save share one company, as the test node has room for a
// hundred companies in all.
test.describe("the form, nothing saved", () => {
  test.describe.configure({ mode: "default" });
  let formOnly: TestCompany;
  test.beforeAll(async () => {
    formOnly = await writableCompany();
  });

  test("the old app's checks stop an entry before anything is written", async ({ page }) => {
    const company = formOnly;
    await openForm(page, company);
    await page.getByRole("button", { name: "Save and new" }).click();
    await expect(page.getByRole("dialog", { name: "Journal Entry" }).getByRole("alert")).toHaveText("A journal entry needs at least two lines.");

    await fillLine(page, 1, "Expenses:Office:Rent", "debit", "500.10");
    await fillLine(page, 2, "Assets:Bank:Checking", "credit", "500");
    await page.getByRole("button", { name: "Save and new" }).click();
    await expect(page.getByRole("dialog", { name: "Journal Entry" }).getByRole("alert")).toHaveText("Debits and credits must be equal (difference $0.10).");
    // Typing a credit clears the line's debit.
    await page.getByLabel("Line 1 credit").fill("3");
    await expect(page.getByLabel("Line 1 debit")).toHaveValue("");

    // One line with an account and no amount: Save fills in the difference and stops, to be checked and saved again.
    const alert = page.getByRole("dialog", { name: "Journal Entry" }).getByRole("alert");
    await page.getByLabel("Line 1 debit").fill("500");
    await page.getByLabel("Line 2 credit").fill("");
    await page.getByRole("button", { name: "Save and new" }).click();
    await expect(alert).toHaveText("Line 2's credit was filled in with $500.00 to balance the entry. Check it and save again.");
    await expect(page.getByLabel("Line 2 credit")).toHaveValue("500.00");
    // Save and Reverse fills it in before asking its date.
    await page.getByLabel("Line 2 credit").fill("");
    await page.getByRole("button", { name: "Save and Reverse" }).click();
    await expect(page.getByLabel("Line 2 credit")).toHaveValue("500.00");
    await expect(page.getByRole("dialog", { name: "Save and Reverse" })).toHaveCount(0);
    expect(await entries(company)).toEqual([]);
  });

  test("Export CSV and Paste Excel carry the lines; Clear 0 Value Lines drops the empty ones", async ({ page, context }) => {
    const company = formOnly;
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openForm(page, company);
    await fillLine(page, 1, "Expenses:Office:Rent", "debit", "500");
    await fillLine(page, 2, "Assets:Bank:Checking", "credit", "500");
    await page.getByLabel("Line 1 description").fill("March");
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export CSV" }).click();
    const stream = await (await download).createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(Buffer.from(chunk));
    const csv = Buffer.concat(chunks).toString("utf8");
    // The names as shown, with their paths; Paste Excel takes those or the names in the books.
    expect(csv).toBe('"Account","Debits","Credits","Description"\n"Expenses › Office › Rent","500","","March"\n"Assets › Bank › Checking","","500",""');

    await page.getByRole("button", { name: "Clear all lines" }).click();
    // The rent line has an account and a zero: Clear 0 Value Lines drops it too.
    await page.evaluate((text) => navigator.clipboard.writeText(text), "expenses:office:supplies\t12.50\t\nExpenses › Office › Rent\t0\t\nAssets:Bank:Checking\t\t12.50");
    await page.getByRole("button", { name: "Paste Excel" }).click();
    await expect(page.getByLabel("Line 1 account")).toHaveValue("Expenses › Office › Supplies");
    await expect(page.getByLabel("Line 3 credit")).toHaveValue("12.50");
    await expect(page.getByRole("row")).toHaveCount(1 + 8 + 1);
    await page.getByRole("button", { name: "Clear 0 Value Lines" }).click();
    await expect(page.getByRole("row")).toHaveCount(1 + 2 + 1);
    await expect(page.getByLabel("Line 2 account")).toHaveValue("Assets › Bank › Checking");
  });

  test("a line's account is cleared by erasing it, and stays clear when the field is left", async ({ page }) => {
    const company = formOnly;
    await openForm(page, company);
    await fillLine(page, 1, "Expenses:Office:Rent", "debit", "10");
    const field = page.getByLabel("Line 1 account");
    await expect(field).toHaveValue("Expenses › Office › Rent");
    // Select it all, then Delete.
    await field.click();
    await field.press("ControlOrMeta+a");
    await field.press("Delete");
    await expect(page.getByRole("listbox")).toBeVisible();
    await field.press("Tab");
    await expect(field).toHaveValue("");

    // Backspace, letter by letter, does the same.
    await fillLine(page, 2, "Assets:Bank:Checking", "credit", "10");
    const second = page.getByLabel("Line 2 account");
    await second.click();
    await second.press("End");
    for (let typed = "Assets › Bank › Checking".length; typed > 0; typed -= 1) await second.press("Backspace");
    await page.getByLabel("Memo").click();
    await expect(second).toHaveValue("");
  });

  test("the form's way out goes back only to a page of the app: opened directly or reloaded, to the Transactions list as the tab left it", async ({ page }) => {
    const company = formOnly;
    // Opened directly in a fresh tab (only a blank page behind it): Cancel goes to the list, not back to the blank page.
    await openForm(page, company);
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page).toHaveURL(/\/app\/transactions$/);
    await expect(page.getByRole("heading", { level: 1, name: "Transactions" })).toBeVisible();

    // Opened from the list, with a filter in its address: Close form goes back to that very address.
    await page.goto("/app/transactions?reportPeriod=all_dates");
    await page.getByRole("button", { name: "New transaction" }).click();
    await page.getByRole("menuitem", { name: "Journal entry" }).click();
    await expect(page.getByRole("dialog", { name: "Journal Entry" })).toBeVisible();
    await page.getByRole("button", { name: "Close form" }).click();
    await expect(page).toHaveURL(/\/app\/transactions\?reportPeriod=all_dates$/);

    // The form reloaded: the tab now opened on it, so Close form goes to the list as the tab last left it (docs/parity/app-shell.md).
    await page.getByRole("button", { name: "New transaction" }).click();
    await page.getByRole("menuitem", { name: "Journal entry" }).click();
    await expect(page.getByRole("dialog", { name: "Journal Entry" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("dialog", { name: "Journal Entry" })).toBeVisible();
    await page.getByRole("button", { name: "Close form" }).click();
    await expect(page).toHaveURL(/\/app\/transactions\?reportPeriod=all_dates$/);
  });
});
