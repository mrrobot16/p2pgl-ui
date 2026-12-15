import { expect, type Page } from "@playwright/test";

import { seedCompanies, test, type TestCompany } from "@tests/e2e/companies";
import { seededCompany } from "@tests/e2e/seeded-books";

// Settings › Books › Node status (docs/parity/node-status.md) against the
// test node: P2P off, so no peers; the small company's books check out,
// and the checks company holds a balance assertion that fails.

async function openStatus(page: Page, company: TestCompany): Promise<void> {
  await seedCompanies(page, [company]);
  await page.goto("/settings/users");
  await page.getByRole("navigation", { name: "Settings" }).getByRole("link", { name: "Node status" }).click();
  await expect(page).toHaveURL(/\/settings\/node$/);
  await expect(page.getByRole("heading", { level: 1, name: "Node status" })).toBeVisible();
}

test("this node: its status, version and peers, from one request", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/ledgers/") && request.method() === "POST") requests.push(request.postData() ?? "");
  });
  await openStatus(page, seededCompany("small"));
  const facts = page.getByRole("region", { name: "This node" });
  // The node the company is opened on.
  await expect(facts.getByText(seededCompany("small").nodeUrl, { exact: true })).toBeVisible();
  await expect(facts.getByText("OK", { exact: true })).toBeVisible();
  await expect(facts.getByText(/^\d+\.\d+\.\d+$/)).toBeVisible();
  await expect(page.getByText("This company has no peers.")).toBeVisible();
  expect(requests.filter((body) => body.includes("NodeStatus"))).toHaveLength(1);
  expect(requests.some((body) => body.includes("verify"))).toBe(false);
});

test("Check the books: the small company's check out, with no assertions", async ({ page }) => {
  await openStatus(page, seededCompany("small"));
  await page.getByRole("button", { name: "Check the books" }).click();
  const found = page.getByRole("status", { name: "What the check found" });
  await expect(found).toContainText(/The books check out: \d+ records checked\./);
  await expect(found).toContainText("Balance assertions: 0 of 0 hold");
  await expect(found).not.toContainText("Quarantined");
});

test("Check the books: a balance assertion that fails shows what it claims and what's there; again asks again", async ({ page }) => {
  await openStatus(page, seededCompany("checks"));
  await page.getByRole("button", { name: "Check the books" }).click();
  const found = page.getByRole("status", { name: "What the check found" });
  await expect(found).toContainText("Balance assertions: 1 of 2 hold");
  const failure = found.getByRole("row").filter({ hasText: "Assets › Bank" });
  expect((await failure.getByRole("cell").allInnerTexts()).map((text) => text.trim())).toEqual(["Assets › Bank", "03/01/2026", "$999.00", "$100.00"]);

  const verifies: string[] = [];
  page.on("request", (request) => {
    if ((request.postData() ?? "").includes("verify")) verifies.push(request.url());
  });
  await page.getByRole("button", { name: "Check the books" }).click();
  await expect.poll(() => verifies.length).toBe(1);
  await expect(found).toContainText("Balance assertions: 1 of 2 hold");
});
