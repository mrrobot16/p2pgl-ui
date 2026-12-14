import { expect, type Page } from "@playwright/test";

import { createCompanyOnNode, seedCompanies, test, type TestCompany } from "@tests/e2e/companies";


// Settings › Manage users (docs/parity/people.md), on a company of its own
// with an admin key. A key gl-node hands out is checked by asking gl-node
// with it.

/** What gl-node says to a key: its answer to a query, or the refusal's code. */
async function askWith(company: TestCompany, key: string, query: string): Promise<{ data?: Record<string, unknown>; code?: string; status: number }> {
  const response = await fetch(`${company.nodeUrl}/ledgers/${company.ledgerName}/graphql`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Api-Key": key },
    body: JSON.stringify({ query })
  });
  if (response.status === 401) return { status: 401 };
  const body = (await response.json()) as { data?: Record<string, unknown>; errors?: { extensions?: { code?: string } }[] };
  return { data: body.data, code: body.errors?.[0]?.extensions?.code, status: response.status };
}

/** Whether a key may write: an empty transaction list is refused for its shape when it may, and FORBIDDEN when it can't. */
async function roleOf(company: TestCompany, key: string): Promise<"refused" | "read" | "write" | "admin"> {
  const access = await askWith(company, key, "{ accessList { userId } }");
  if (access.status === 401) return "refused";
  if (access.data?.accessList) return "admin";
  const write = await askWith(company, key, 'mutation { openAccount(name: "Assets:Probe", date: "2026-01-01") }');
  return write.code === "FORBIDDEN" ? "read" : "write";
}

async function openUsers(page: Page, company: TestCompany): Promise<void> {
  await seedCompanies(page, [company]);
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/settings\/users$/);
  await expect(page.getByRole("heading", { level: 1, name: "Manage users" })).toBeVisible();
}

async function keyShown(page: Page, name: string): Promise<string> {
  const panel = page.getByRole("dialog", { name: `${name}'s key` });
  await expect(panel).toContainText(`Copy it now: it won't be shown again. Send it to ${name} safely; they sign in with it.`);
  const key = (await panel.getByLabel(`${name}'s key`).innerText()).trim();
  await panel.getByRole("button", { name: "Done" }).click();
  return key;
}

function rowOf(page: Page, name: string) {
  return page.getByRole("row").filter({ has: page.getByRole("cell", { name, exact: true }) });
}

test("Settings opens Manage users: everyone with access, by name", async ({ page }) => {
  const company = await createCompanyOnNode({ personName: "Owner" });
  await openUsers(page, company);
  await expect(page.getByRole("columnheader")).toHaveText(["Name", "Role", "Key expires", "Status", "Action"]);
  // Your own row says so (`me`); read once it's drawn.
  await expect.poll(async () => (await rowOf(page, "Owner (you)").getByRole("cell").allInnerTexts()).slice(0, 4)).toEqual(["Owner (you)", "Admin", "—", "Active"]);
  await expect(page.getByRole("link", { name: "Settings", exact: true })).toHaveAttribute("aria-current", "page");
});

test("adding someone shows their key once, and it works with the role chosen", async ({ page, context }) => {
  const company = await createCompanyOnNode({ personName: "Owner" });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openUsers(page, company);
  await page.getByRole("button", { name: "Add user" }).click();
  const panel = page.getByRole("dialog", { name: "Add user" });
  await panel.getByLabel("Name").fill("Bea Bookkeeper");
  await expect(panel.getByLabel("Standard")).toBeChecked();
  await panel.getByLabel("Read only").check();
  await panel.getByLabel("Key expires").fill("2099-12-31");
  await panel.getByRole("button", { name: "Save" }).click();

  await page.getByRole("dialog", { name: "Bea Bookkeeper's key" }).getByRole("button", { name: "Copy" }).click();
  await expect(page.getByText("Key copied")).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  const key = await keyShown(page, "Bea Bookkeeper");
  // Said once the key's panel is closed, so it never covers the key.
  await expect(page.getByText("Bea Bookkeeper added")).toBeVisible();
  expect(copied).toBe(key);
  expect(await roleOf(company, key)).toBe("read");
  await expect.poll(async () => (await rowOf(page, "Bea Bookkeeper").getByRole("cell").allInnerTexts()).slice(0, 4)).toEqual(["Bea Bookkeeper", "Read only", "12/31/2099", "Active"]);
});

test("rename, a new role (and key, the old one stopped), then remove access", async ({ page }) => {
  const company = await createCompanyOnNode({ personName: "Owner" });
  await openUsers(page, company);
  await page.getByRole("button", { name: "Add user" }).click();
  await page.getByRole("dialog", { name: "Add user" }).getByLabel("Name").fill("Carl");
  await page.getByRole("dialog", { name: "Add user" }).getByRole("button", { name: "Save" }).click();
  const firstKey = await keyShown(page, "Carl");
  expect(await roleOf(company, firstKey)).toBe("write");

  await page.getByRole("button", { name: "Edit Carl" }).click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  await page.getByRole("dialog", { name: "Rename" }).getByLabel("Name").fill("Carla");
  await page.getByRole("dialog", { name: "Rename" }).getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Carla renamed")).toBeVisible();
  await expect(rowOf(page, "Carla")).toHaveCount(1);
  expect(await roleOf(company, firstKey)).toBe("write");

  await page.getByRole("button", { name: "Edit Carla" }).click();
  await page.getByRole("menuitem", { name: "Change role or expiry" }).click();
  await page.getByRole("dialog", { name: "Change role or expiry" }).getByLabel("Admin").check();
  await page.getByRole("dialog", { name: "Change role or expiry" }).getByRole("button", { name: "Save" }).click();
  const confirm = page.getByRole("dialog", { name: "Give Carla a new key?" });
  await expect(confirm).toContainText("Their current key stops working.");
  await confirm.getByRole("button", { name: "Give a new key" }).click();
  const adminKey = await keyShown(page, "Carla");
  expect(await roleOf(company, firstKey)).toBe("refused");
  expect(await roleOf(company, adminKey)).toBe("admin");
  expect((await rowOf(page, "Carla").getByRole("cell").allInnerTexts())[1]).toBe("Admin");

  await page.getByRole("button", { name: "Edit Carla" }).click();
  await page.getByRole("menuitem", { name: "Remove access" }).click();
  const remove = page.getByRole("dialog", { name: "Remove Carla's access?" });
  await expect(remove).toContainText("If it's your own key, you lose access too.");
  await remove.getByRole("button", { name: "Remove access" }).click();
  await expect(page.getByText("Carla's access removed")).toBeVisible();
  await expect(rowOf(page, "Carla")).toHaveCount(0);
  expect(await roleOf(company, adminKey)).toBe("refused");
});

test("New key gives the same role a new key; a key that isn't an admin's is told so", async ({ page }) => {
  const company = await createCompanyOnNode({ personName: "Owner" });
  await openUsers(page, company);
  await page.getByRole("button", { name: "Add user" }).click();
  await page.getByRole("dialog", { name: "Add user" }).getByLabel("Name").fill("Dana");
  await page.getByRole("dialog", { name: "Add user" }).getByRole("button", { name: "Save" }).click();
  const firstKey = await keyShown(page, "Dana");
  await page.getByRole("button", { name: "Edit Dana" }).click();
  await page.getByRole("menuitem", { name: "New key" }).click();
  await page.getByRole("dialog", { name: "Give Dana a new key?" }).getByRole("button", { name: "Give a new key" }).click();
  const secondKey = await keyShown(page, "Dana");
  expect(await roleOf(company, firstKey)).toBe("refused");
  expect(await roleOf(company, secondKey)).toBe("write");

  // A write key: no Manage users in Settings, and its address says the key can't open it.
  const writer = await page.context().newPage();
  await seedCompanies(writer, [{ ...company, key: secondKey }]);
  await writer.goto("/settings");
  await expect(writer).toHaveURL(/\/settings\/company$/);
  await expect(writer.getByRole("navigation", { name: "Settings" }).getByRole("link", { name: "Manage users" })).toHaveCount(0);
  await writer.goto("/settings/users");
  await expect(writer.getByText("Your key can't open this page.")).toBeVisible();
});
