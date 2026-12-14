import { expect } from "@playwright/test";

import { grantKey, seedCompanies, test, type TestCompany } from "@tests/e2e/companies";
import { seededCompany } from "@tests/e2e/seeded-books";

// The app shell as it ships (docs/parity/app-shell.md), signed in to a
// company with a read key: the seeded small one, since the test node serves
// at most 100 companies (gl-node's `maxLedgers`).

let company: TestCompany;

test.beforeAll(async () => {
  company = await grantKey(seededCompany("small"), "READ", "E2E Shell reader");
});

test.beforeEach(async ({ page }) => {
  await seedCompanies(page, [company]);
});

test("the shell shows the rail's logo and the header's theme menu", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("newGL");
  await expect(page.getByRole("link", { name: "Go to home" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Choose theme" })).toBeVisible();
});

test("the tab icon is the logo, as SVG", async ({ page, request }) => {
  await page.goto("/sign-in");
  const icon = page.locator('link[rel="icon"]');
  await expect(icon).toHaveAttribute("href", /^\/logo\.svg/);
  await expect(icon).toHaveAttribute("type", "image/svg+xml");
  const response = await request.get("/logo.svg");
  expect(response.ok()).toBe(true);
});

test("only backed areas are in the navigation: Home, Reports, Accounting and Settings, and nothing not yet built", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Go to home" })).toBeVisible();
  const main = page.getByRole("navigation", { name: "Main" });
  await expect(main.getByRole("link").first()).toHaveAccessibleName("Home");
  await expect(main.getByRole("link", { name: "Home", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(main.getByRole("link", { name: "Reports", exact: true })).toBeVisible();
  // The test node doesn't hold this company's banks, and its key can only read (`me`): Accounting opens
  // the chart, and Settings its first page a read key may open, Company.
  await expect(main.getByRole("link", { name: "Accounting", exact: true })).toHaveAttribute("href", "/app/chart-of-accounts");
  await expect(page.getByRole("link", { name: "Settings", exact: true })).toHaveAttribute("href", "/settings/company");
  for (const label of ["Expenses", "Sales", "More apps"]) {
    await expect(page.getByRole("link", { name: label, exact: true })).toHaveCount(0);
  }
});

test("the theme menu offers Light and Dark, and the choice is kept", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Choose theme" }).click();
  const choices = page.getByRole("menuitemradio");
  await expect(choices).toHaveText(["Light", "Dark"]);

  await page.getByRole("menuitemradio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await expect(page.getByRole("menuitemradio")).toHaveCount(0);

  await page.reload();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);

  await page.getByRole("button", { name: "Choose theme" }).click();
  await expect(page.getByRole("menuitemradio", { name: "Dark" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("menuitemradio", { name: "Light" }).click();
  await expect(page.locator("html")).toHaveClass(/\blight\b/);
  await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
});

test("the theme menu closes on Escape and gives focus back", async ({ page }) => {
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Choose theme" });
  await trigger.click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("light and dark paint the shell from their tokens", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const rail = page.locator("aside.side-nav");
  await expect(rail).toHaveCSS("background-color", "rgb(240, 244, 246)");
  await expect(page.locator("header.top-header")).toHaveCSS("background-color", "rgb(255, 255, 255)");

  await page.emulateMedia({ colorScheme: "dark" });
  await expect(rail).toHaveCSS("background-color", "rgb(26, 29, 33)");
  await expect(page.locator("header.top-header")).toHaveCSS("background-color", "rgb(30, 33, 36)");
});
