import { expect, test } from "@playwright/test";

import { askBank } from "@tests/e2e/bank-companies";
import { createCompanyOnNode, grantKey, seedCompanies, type TestCompany } from "@tests/e2e/companies";

// *Reverse* in an entry's window (docs/parity/transactions.md, *One
// transaction*): one company for the file, its entries written first.

test.describe.configure({ mode: "default" });

type Line = [string, string, string?];
type Written = { company: TestCompany; wages: string; check: string; withPayee: string };

let books: Written;

async function write(company: TestCompany, input: { date: string; payee?: string; narration: string; type: string; reference?: string; lines: Line[] }): Promise<string> {
  const metadata = [{ key: "ui-type", value: input.type }, ...(input.reference ? [{ key: "ui-ref", value: input.reference }] : [])];
  const postings = input.lines.map(([account, number, memo]) => ({ account, amount: { number, currency: "USD" }, ...(memo ? { metadata: [{ key: "ui-memo", value: memo }] } : {}) }));
  const data = await askBank(company, "mutation($input: TransactionInput!) { appendTransaction(input: $input) { txid } }", {
    input: { date: input.date, payee: input.payee ?? null, narration: input.narration, metadata, postings }
  });
  return (data.appendTransaction as { txid: string }).txid;
}

test.beforeAll(async () => {
  const company = await createCompanyOnNode({ role: "WRITE" });
  for (const [name, date] of [["Assets:Bank:Checking", "2026-01-01"], ["Expenses:Wages", "2026-01-01"], ["Liabilities:Wages", "2026-01-01"], ["Liabilities:Loan", "2026-12-05"]])
    await askBank(company, 'mutation($name: String!, $date: Date!) { openAccount(name: $name, date: $date, currencies: ["USD"]) }', { name, date });
  books = {
    company,
    wages: await write(company, { date: "2026-11-30", narration: "Accrued wages", type: "journal", reference: "7", lines: [["Expenses:Wages", "500.00"], ["Liabilities:Wages", "-500.00"]] }),
    check: await write(company, { date: "2026-11-20", narration: "Lunch", type: "check", lines: [["Expenses:Wages", "20.00"], ["Assets:Bank:Checking", "-20.00"]] }),
    withPayee: await write(company, { date: "2026-11-25", payee: "Staff", narration: "Bonus", type: "journal", lines: [["Expenses:Wages", "80.00", "November"], ["Liabilities:Wages", "-80.00"]] })
  };
});

/** The reversals in the books: `[date, narration, ui-ref, ui-type, [[account, number]…]]`. */
async function reversals(company: TestCompany): Promise<[string, string, string, string, [string, string][]][]> {
  const data = await askBank(company, "{ journal(limit: 100) { date narration metadata { key value } postings { account amount { number } } } }");
  const journal = data.journal as { date: string; narration: string | null; metadata: { key: string; value: string }[]; postings: { account: string; amount: { number: string } }[] }[];
  const value = (metadata: { key: string; value: string }[], key: string) => metadata.find((entry) => entry.key === key)?.value ?? "";
  return journal
    .filter((entry) => entry.narration?.startsWith("Reversal of"))
    .map((entry) => [entry.date, entry.narration ?? "", value(entry.metadata, "ui-ref"), value(entry.metadata, "ui-type"), entry.postings.map((posting): [string, string] => [posting.account, posting.amount.number])]);
}

test("Reverse opens the form filled with the opposite entry; Close form goes back to it, and saving writes it", async ({ page }) => {
  await seedCompanies(page, [books.company]);
  await page.goto(`/app/transactions?txid=${books.wages}`);
  await page.getByRole("dialog", { name: "Transaction" }).getByRole("button", { name: "Reverse" }).click();
  await expect(page).toHaveURL(new RegExp(`/app/journal\\?reverse=${books.wages}$`));
  const form = page.getByRole("dialog", { name: "Journal Entry #7-R" });
  await expect(form).toBeVisible();
  await expect(page.getByLabel("Journal date")).toHaveValue("2026-12-01");
  await expect(page.getByLabel("Journal no.")).toHaveValue("7-R");
  await expect(page.getByLabel("Currency", { exact: true })).toHaveValue("USD");
  await expect(page.getByLabel("Memo")).toHaveValue('Reversal of "Accrued wages" of 2026-11-30');
  await expect(page.getByLabel("Line 1 account")).toHaveValue("Expenses › Wages");
  await expect(page.getByLabel("Line 1 debit")).toHaveValue("");
  await expect(page.getByLabel("Line 1 credit")).toHaveValue("500");
  await expect(page.getByLabel("Line 2 account")).toHaveValue("Liabilities › Wages");
  await expect(page.getByLabel("Line 2 debit")).toHaveValue("500");
  await expect(page.getByText("aren't carried over")).toHaveCount(0);
  // Dated before the entry it reverses: a note, gone again on the same day or later.
  const note = page.getByText("Dated before the entry it reverses (11/30/2026).");
  await expect(note).toHaveCount(0);
  await page.getByLabel("Journal date").fill("2026-11-29");
  await expect(note).toBeVisible();
  await page.getByLabel("Journal date").fill("2026-11-30");
  await expect(note).toHaveCount(0);
  await page.getByLabel("Journal date").fill("2026-12-01");
  // Nothing is written until it's saved.
  expect(await reversals(books.company)).toEqual([]);

  await page.getByRole("button", { name: "Close form" }).click();
  await expect(page).toHaveURL(new RegExp(`/app/transactions\\?.*txid=${books.wages}`));
  await page.getByRole("dialog", { name: "Transaction" }).getByRole("button", { name: "Reverse" }).click();
  await expect(form).toBeVisible();
  await page.getByRole("button", { name: "Save and new" }).click();
  await expect(page.getByText("Journal entry saved")).toBeVisible();
  // The address forgets the reversal: a reload starts a new entry.
  await expect(page).toHaveURL(/\/app\/journal$/);
  expect(await reversals(books.company)).toEqual([["2026-12-01", 'Reversal of "Accrued wages" of 2026-11-30', "7-R", "journal", [["Expenses:Wages", "-500"], ["Liabilities:Wages", "500"]]]]);
});

test("an account that opens after the date asks to open it earlier, then saves", async ({ page }) => {
  await seedCompanies(page, [books.company]);
  await page.goto(`/app/journal?reverse=${books.wages}`);
  await expect(page.getByLabel("Journal no.")).toHaveValue("7-R");
  const line = page.getByLabel("Line 2 account");
  await line.click();
  await line.fill("Loan");
  await page.getByRole("listbox").getByRole("option", { name: "Liabilities › Loan" }).click();
  const save = page.getByRole("button", { name: "Save and new" });
  await save.click();
  // Over the full-screen form, not behind it.
  const question = page.getByRole("dialog", { name: "Open Loan earlier?" });
  await expect(question).toContainText("Loan opens on 12/05/2026, after this transaction (12/01/2026).");
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(line).toHaveValue("Liabilities › Loan");
  expect((await reversals(books.company)).filter(([, , , , postings]) => postings.some(([account]) => account === "Liabilities:Loan"))).toEqual([]);

  await save.click();
  await question.getByRole("button", { name: "Open from 12/01/2026" }).click();
  await expect(page.getByText("Journal entry saved")).toBeVisible();
  expect((await reversals(books.company)).filter(([, , , , postings]) => postings.some(([account]) => account === "Liabilities:Loan"))).toEqual([
    ["2026-12-01", 'Reversal of "Accrued wages" of 2026-11-30', "7-R", "journal", [["Expenses:Wages", "-500"], ["Liabilities:Loan", "500"]]]
  ]);
  const opened = await askBank(books.company, "{ accounts { name openedOn } }");
  expect((opened.accounts as { name: string; openedOn: string }[]).find((account) => account.name === "Liabilities:Loan")?.openedOn).toBe("2026-12-01");
});

test("a payee and line descriptions aren't carried, and the form says so", async ({ page }) => {
  await seedCompanies(page, [books.company]);
  await page.goto(`/app/journal?reverse=${books.withPayee}`);
  await expect(page.getByRole("dialog", { name: "Journal Entry" })).toBeVisible();
  await expect(page.getByText("The payee and the lines' descriptions aren't carried over.")).toBeVisible();
  await expect(page.getByLabel("Line 1 credit")).toHaveValue("80");
});

test("no Reverse on a check; an address that can't be reversed says why", async ({ page }) => {
  await seedCompanies(page, [books.company]);
  await page.goto(`/app/transactions?txid=${books.check}`);
  const entryWindow = page.getByRole("dialog", { name: "Transaction" });
  await expect(entryWindow.getByText("Lunch")).toBeVisible();
  await expect(entryWindow.getByRole("button", { name: "Reverse" })).toHaveCount(0);

  await page.goto(`/app/journal?reverse=${books.check}`);
  const form = page.getByRole("dialog", { name: "Journal Entry" });
  await expect(form.getByRole("alert")).toHaveText("This transaction can't be reversed here.");
  await expect(page.getByLabel("Journal no.")).toHaveValue("");
  await page.goto(`/app/journal?reverse=${"0".repeat(64)}`);
  await expect(form.getByRole("alert")).toHaveText("This transaction isn't in these books.");
  await page.goto("/app/journal?reverse=not-an-entry");
  await expect(form.getByRole("alert")).toHaveText("This transaction isn't in these books.");
});

test("a key that can only read has no Reverse", async ({ page }) => {
  await seedCompanies(page, [await grantKey(books.company, "READ")]);
  await page.goto(`/app/transactions?txid=${books.wages}`);
  const entryWindow = page.getByRole("dialog", { name: "Transaction" });
  await expect(entryWindow.getByText("Accrued wages")).toBeVisible();
  await expect(entryWindow.getByRole("button", { name: "Reverse" })).toHaveCount(0);
});
