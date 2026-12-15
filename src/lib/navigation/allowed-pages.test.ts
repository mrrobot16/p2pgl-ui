import { describe, expect, test } from "bun:test";

import { pageAllowed, pageRefusal, shownNavigation } from "@/lib/navigation/allowed-pages";

const READ = ["accounts", "balanceSheet", "connectedBanks", "health", "incomeStatement", "journal", "records", "trialBalance"];
const WRITE = [...READ, "appendTransaction", "bankInbox", "classifyBankTransactions"];
const ADMIN = [...WRITE, "accessList", "grantAccess", "verify"];

describe("pageAllowed", () => {
  test("a page whose first request lists a field the key may run", () => {
    expect(pageAllowed("/app/transactions", READ)).toBe(true);
    expect(pageAllowed("/app/journal", READ)).toBe(false);
    expect(pageAllowed("/app/journal", WRITE)).toBe(true);
    expect(pageAllowed("/app/reports/balance-sheet?at=2026-01-01", READ)).toBe(true);
    expect(pageAllowed("/settings/users", WRITE)).toBe(false);
    expect(pageAllowed("/settings/users", ADMIN)).toBe(true);
  });

  test("Settings › Node › Companies is open to every key, and with no company open every page shows", () => {
    expect(pageAllowed("/settings/companies", [])).toBe(true);
    expect(pageAllowed("/settings/users", null)).toBe(true);
  });
});

describe("pageRefusal", () => {
  test("says the key can't, or for the banks that the node doesn't hold them", () => {
    expect(pageRefusal("/settings/users", READ)).toBe("Your key can't open this page.");
    expect(pageRefusal("/app/banking", ["accounts"])).toBe("Bank connections aren't set up on this node.");
    expect(pageRefusal("/app/banking", READ)).toBeNull();
  });
});

describe("shownNavigation", () => {
  test("a read key: no Manage users; Settings opens Company", () => {
    const shown = shownNavigation(READ);
    expect(shown.categories.flatMap((category) => category.items.map((item) => item.label))).toEqual(["Bank Transactions", "Chart of Accounts", "Transactions", "Projects"]);
    expect(shown.settingsGroups.flatMap((group) => group.items.map((item) => item.label))).toEqual(["Company", "Node status", "Companies"]);
    expect(shown.settingsLink?.href).toBe("/settings/company");
    expect(shown.firstPage).toEqual({ label: "Bank Transactions", href: "/app/banking" });
  });

  test("a node without the company's bank feed: Chart of Accounts comes first", () => {
    const shown = shownNavigation(READ.filter((field) => field !== "connectedBanks"));
    expect(shown.firstPage?.href).toBe("/app/chart-of-accounts");
  });

  test("an admin sees every page", () => {
    expect(shownNavigation(ADMIN).settingsLink?.href).toBe("/settings/users");
  });

  test("while me is asked, only what every key may open", () => {
    const shown = shownNavigation([]);
    expect(shown.categories).toEqual([]);
    expect(shown.railLinks.map((link) => link.label)).toEqual(["Home"]);
    expect(shown.settingsLink?.href).toBe("/settings/company");
  });
});
