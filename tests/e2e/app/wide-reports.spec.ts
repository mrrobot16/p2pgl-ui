import { expect, test, type Locator, type Page } from "@playwright/test";

import { grantKey, seedCompanies } from "@tests/e2e/companies";
import { seededCompany } from "@tests/e2e/seeded-books";

// Reports of several columns (docs/parity/reports.md, Wide reports).

const YEAR = "reportPeriod=custom&from=2026-01-01&to=2026-12-31";

async function openReport(page: Page, address: string): Promise<{ card: Locator; scroller: Locator; frame: Locator }> {
  await page.goto(address);
  await expect(page.getByRole("table")).toBeVisible();
  const scroller = page.getByRole("group", { name: "Report columns" });
  return { card: page.locator(".report-print-card"), scroller, frame: page.locator(".report-wide-frame") };
}

async function widthOf(locator: Locator): Promise<number> {
  return (await locator.boundingBox())?.width ?? 0;
}

async function leftOf(locator: Locator): Promise<number> {
  return Math.round((await locator.boundingBox())?.x ?? -1);
}

test("the card grows with its columns until it fills the window; a drill-down's is 840px", async ({ page }) => {
  // Keys of their own: gl-node's rate limit counts per key.
  await seedCompanies(page, [await grantKey(seededCompany("small"), "READ", "E2E Wide card")]);
  await page.setViewportSize({ width: 1800, height: 900 });
  const { card, frame } = await openReport(page, `/app/reports/profit-loss?${YEAR}`);
  expect(await widthOf(card)).toBe(840);

  await page.getByLabel("Display columns by").selectOption("months");
  await expect(page.getByRole("columnheader")).toHaveCount(14);
  const grown = await widthOf(card);
  expect(grown).toBeGreaterThan(1200);
  expect(grown).toBeLessThan(1600);
  // Everything fits: nothing hidden on either side.
  await expect(frame).toHaveAttribute("data-holds-total");
  await expect(frame).not.toHaveAttribute("data-more-after");

  await page.getByRole("button", { name: "$250.50: entries for Sales, Feb 2026" }).click();
  await expect(page.getByRole("button", { name: "Back to Summary" })).toBeVisible();
  expect(await widthOf(card)).toBe(840);
});

test("scrolled sideways, with the arrow keys too: Account and Total stay, and a shadow marks each side with more", async ({ page }) => {
  await seedCompanies(page, [await grantKey(seededCompany("small"), "READ", "E2E Wide scroll")]);
  await page.setViewportSize({ width: 1280, height: 900 });
  const { scroller, frame } = await openReport(page, `/app/reports/profit-loss?${YEAR}&displayColumnsBy=months`);
  const account = page.getByRole("columnheader", { name: "Account" });
  const total = page.getByRole("columnheader", { name: "Total" });
  const january = page.getByRole("columnheader", { name: "Jan 2026" });
  await expect(frame).toHaveAttribute("data-more-after");
  await expect(frame).not.toHaveAttribute("data-more-before");
  expect(await widthOf(account)).toBeGreaterThanOrEqual(200);
  const before = { account: await leftOf(account), total: await leftOf(total), january: await leftOf(january) };
  await expect(total).toBeInViewport({ ratio: 1 });

  await scroller.focus();
  await page.keyboard.press("ArrowRight");
  await expect(frame).toHaveAttribute("data-more-before");
  expect(await leftOf(january)).toBeLessThan(before.january);
  expect(await leftOf(account)).toBe(before.account);
  expect(await leftOf(total)).toBe(before.total);

  await scroller.evaluate((element) => element.scrollTo({ left: element.scrollWidth }));
  await expect(frame).not.toHaveAttribute("data-more-after");
  await expect(frame).toHaveAttribute("data-more-before");

  // Too narrow for both: only Account stays.
  await page.setViewportSize({ width: 700, height: 900 });
  await expect(frame).not.toHaveAttribute("data-holds-total");
  await scroller.evaluate((element) => element.scrollTo({ left: 0 }));
  await expect.poll(() => leftOf(january)).toBeGreaterThan(before.account);
  expect(await leftOf(total)).toBeGreaterThan(700);
});

test("a wide report's columns still resize, and a double-click puts one back", async ({ page }) => {
  await seedCompanies(page, [await grantKey(seededCompany("small"), "READ", "E2E Wide resize")]);
  await page.setViewportSize({ width: 1280, height: 900 });
  const { frame } = await openReport(page, `/app/reports/profit-loss?${YEAR}&displayColumnsBy=months`);
  await expect(frame).toHaveAttribute("data-holds-total");
  for (const name of ["Jan 2026", "Account"]) {
    const heading = page.getByRole("columnheader", { name });
    const handle = page.getByRole("separator", { name: `Resize ${name}` });
    const before = await widthOf(heading);
    const edge = await handle.boundingBox();
    if (!edge) throw new Error("The handle is on screen.");
    await page.mouse.move(edge.x + edge.width - 1, edge.y + 5);
    await page.mouse.down();
    await page.mouse.move(edge.x + edge.width + 59, edge.y + 5, { steps: 4 });
    await page.mouse.up();
    await expect.poll(async () => Math.abs((await widthOf(heading)) - before - 60)).toBeLessThanOrEqual(2);
    await handle.dblclick();
    await expect.poll(async () => Math.abs((await widthOf(heading)) - before)).toBeLessThanOrEqual(2);
  }
  await expect(page.getByRole("columnheader", { name: "Total" })).toBeInViewport({ ratio: 1 });
});

test("printing: a year by months on one landscape page, a comparison upright, and over 13 columns says so", async ({ page }) => {
  await seedCompanies(page, [await grantKey(seededCompany("small"), "READ", "E2E Wide print")]);
  const printed = async () => {
    const text = (await page.pdf({ preferCSSPageSize: true })).toString("latin1");
    return [...text.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)].map((match) => (Number(match[1]) > Number(match[2]) ? "landscape" : "upright"));
  };
  const { frame } = await openReport(page, `/app/reports/profit-loss?${YEAR}&displayColumnsBy=months`);
  await expect(frame).toHaveAttribute("data-holds-total");
  expect(await printed()).toEqual(["landscape"]);
  // Laid out on the page's 960px, the whole table is on it.
  await page.setViewportSize({ width: 960, height: 720 });
  await page.emulateMedia({ media: "print" });
  const table = await page.getByRole("table").boundingBox();
  expect((table?.x ?? 0) + (table?.width ?? 9999)).toBeLessThanOrEqual(960);
  await page.emulateMedia({ media: "screen" });

  await openReport(page, `/app/reports/balance-sheet?${YEAR}&compareTo=previous_year`);
  expect(await printed()).toEqual(["upright"]);

  await openReport(page, `/app/reports/profit-loss?${YEAR}&displayColumnsBy=weeks`);
  const message = page.getByText("54 columns are too many to print on a page. Show 13 or fewer, then print again.");
  await expect(message).toBeHidden();
  await page.emulateMedia({ media: "print" });
  await expect(message).toBeVisible();
  await expect(page.getByRole("table")).toBeHidden();
});
