import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

import { createCompanyOnNode, grantKey, readStoredCompanies, seedCompanies } from "@tests/e2e/companies";
import { runningGlNode } from "@tests/e2e/settings";

// The company's name, its label (docs/parity/company-label.md): asked for
// when a company is made, with its ID filled from it; shown wherever the
// company is named; set by an admin in Settings › Company.

function companyPickerButton(page: Page) {
  return page.locator("header.top-header").getByRole("button", { name: /./ }).first();
}

test("Create company: the name, its ID filled from it, and the name wherever the company is named", async ({ page }) => {
  const node = runningGlNode();
  const suffix = randomBytes(4).toString("hex");
  const name = `Acme Books, LLC ${suffix}`;
  const ledgerName = `acme-books-llc-${suffix}`;
  await page.goto("/create-company");
  await page.getByLabel("Node URL").fill(node.url);
  await page.getByRole("button", { name: "Create" }).click();
  await expect(page.getByText("Enter the company's name.")).toBeVisible();

  await page.getByLabel("Company name").fill(name);
  await expect(page.getByLabel("Company ID")).toHaveValue(ledgerName);
  await page.getByLabel("Your name").fill("Ana Ruiz");
  await page.getByLabel("Operator key").fill(node.operatorKey);
  await page.getByRole("button", { name: "Create" }).click();
  await expect(page.getByRole("heading", { name: `Your key to ${name}` })).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(companyPickerButton(page)).toHaveText(name);
  expect((await readStoredCompanies(page))?.companies.map((company) => company.ledgerName)).toEqual([ledgerName]);

  await page.goto("/app/reports/trial-balance");
  await expect(page.getByRole("region", { name: "Trial Balance" })).toContainText(name);

  await page.goto("/settings/company");
  const info = page.getByRole("region", { name: "Company info" });
  await expect(info).toContainText(name);
  await expect(info).toContainText(ledgerName);
});

test("Settings › Company: an admin edits the name, which another key sees; a read key has no Edit", async ({ page }) => {
  const company = await createCompanyOnNode();
  const reader = await grantKey(company, "READ", "Rae Reader");
  await seedCompanies(page, [company]);
  await page.goto("/settings/company");
  const info = page.getByRole("region", { name: "Company info" });
  await expect(info).toContainText("None set");
  await expect(info).toContainText(company.ledgerName);
  await expect(companyPickerButton(page)).toHaveText(company.ledgerName);

  await page.getByRole("button", { name: "Edit company name" }).click();
  const panel = page.getByRole("dialog", { name: "Company name" });
  await panel.getByLabel("Company name").fill("   ");
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(panel.getByText("Enter the company's name.")).toBeVisible();
  await panel.getByLabel("Company name").fill("  Ruiz & Daughters  ");
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Company name saved")).toBeVisible();
  // Kept as gl-node keeps it: spaces at either end dropped.
  await expect(info).toContainText("Ruiz & Daughters");
  await expect(companyPickerButton(page)).toHaveText("Ruiz & Daughters");

  // Another key on another tab: the name from its sign-in, no Edit.
  const readerTab = await page.context().newPage();
  await readerTab.goto("/sign-in");
  await readerTab.getByLabel("Node URL").fill(reader.nodeUrl);
  await readerTab.getByLabel("Company ID").fill(reader.ledgerName);
  await readerTab.getByLabel("Key").fill(reader.key);
  await readerTab.getByRole("button", { name: "Sign in" }).click();
  await expect(companyPickerButton(readerTab)).toHaveText("Ruiz & Daughters");
  await readerTab.goto("/settings");
  await expect(readerTab).toHaveURL(/\/settings\/company$/);
  await expect(readerTab.getByRole("region", { name: "Company info" })).toContainText("Ruiz & Daughters");
  await expect(readerTab.getByRole("button", { name: "Edit company name" })).toHaveCount(0);
});

test("the picker shows each company's ID under a name that differs", async ({ page }) => {
  const named = await createCompanyOnNode();
  const plain = await createCompanyOnNode();
  const node = runningGlNode();
  await fetch(`${named.nodeUrl}/ledgers/${named.ledgerName}/graphql`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Api-Key": node.operatorKey },
    body: JSON.stringify({ query: 'mutation { setLabel(label: "Named Co") }' })
  });
  await seedCompanies(page, [named, plain]);
  await page.goto("/settings/company");
  await expect(companyPickerButton(page)).toHaveText("Named Co");
  await companyPickerButton(page).click();
  const menu = page.getByRole("menu", { name: "Companies" });
  await expect(menu.getByRole("menuitemradio")).toHaveText([`Named Co${named.ledgerName}`, plain.ledgerName]);
});
