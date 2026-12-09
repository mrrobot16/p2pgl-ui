import { expect, test, type Locator, type Page } from "@playwright/test";

import { seedCompanies } from "@tests/e2e/companies";
import { seededCompany } from "@tests/e2e/seeded-books";

// Columns resized with the mouse (the maintainer, 2026-12-03), on every
// table: a heading's right edge drags, a double-click puts the column back,
// the arrow keys move it once focused, and the widths last for the tab's
// session. Tried on the chart of accounts (a fixed-layout table) and a
// report (one that lays itself out until a column is resized).

async function widthOf(heading: Locator): Promise<number> {
  return Math.round((await heading.boundingBox())?.width ?? 0);
}

/** Drags a heading's edge `distance` pixels; `during` runs before the mouse is let go. */
async function dragEdge(page: Page, handle: Locator, distance: number, during?: () => Promise<void>): Promise<void> {
  const box = await handle.boundingBox();
  if (!box) throw new Error("The resize handle isn't on screen.");
  const middle = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width / 2, middle);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + distance / 2, middle);
  await page.mouse.move(box.x + box.width / 2 + distance, middle);
  if (during) await during();
  await page.mouse.up();
}

test("the chart's columns: drag a heading's edge, kept on reload, the arrow keys, double-click puts it back", async ({ page }) => {
  await seedCompanies(page, [seededCompany("small")]);
  await page.goto("/app/chart-of-accounts");
  const heading = page.getByRole("columnheader", { name: "Account type" });
  await expect(heading).toBeVisible();
  const name = page.getByRole("columnheader", { name: "Name" });
  const before = await widthOf(heading);
  const nameBefore = await widthOf(name);
  const handle = page.getByRole("separator", { name: "Resize Account type" });

  // The column follows the mouse while it's dragged, not only once it's let go.
  await dragEdge(page, handle, 60, () => expect.poll(() => widthOf(heading)).toBe(before + 60));
  await expect.poll(() => widthOf(heading)).toBe(before + 60);
  // Name takes what's left: the table still fills its space.
  await expect.poll(() => widthOf(name)).toBe(nameBefore - 60);

  await page.reload();
  await expect.poll(() => widthOf(heading)).toBe(before + 60);

  await handle.focus();
  await page.keyboard.press("ArrowLeft");
  await expect.poll(() => widthOf(heading)).toBe(before + 44);
  await expect(handle).toHaveAttribute("aria-valuenow", String(before + 44));

  await handle.dblclick();
  await expect.poll(() => widthOf(heading)).toBe(before);
  await expect.poll(() => widthOf(name)).toBe(nameBefore);
  await expect(handle).not.toHaveAttribute("aria-valuenow");

  // Never narrower than 48px.
  const currency = page.getByRole("columnheader", { name: "Currency" });
  await dragEdge(page, page.getByRole("separator", { name: "Resize Currency" }), -400);
  await expect.poll(() => widthOf(currency)).toBe(48);
});

test("a report's column, once Account has given up its room, makes the table scroll sideways; double-click puts it back", async ({ page }) => {
  await seedCompanies(page, [seededCompany("small")]);
  await page.goto("/app/reports/trial-balance");
  const debit = page.getByRole("columnheader", { name: "Debit" });
  await expect(debit).toBeVisible();
  const handle = page.getByRole("separator", { name: "Resize Debit" });
  const before = await widthOf(debit);
  const scroller = page.locator("table").first().locator("xpath=..");
  const overflows = () => scroller.evaluate((element) => element.scrollWidth > element.clientWidth);
  expect(await overflows()).toBe(false);

  await dragEdge(page, handle, 1600);
  await expect.poll(() => widthOf(debit)).toBe(before + 1600);
  await expect.poll(overflows).toBe(true);

  await handle.scrollIntoViewIfNeeded();
  await handle.dblclick();
  await expect.poll(() => widthOf(debit)).toBe(before);
  await expect.poll(overflows).toBe(false);
});
