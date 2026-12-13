import { describe, expect, test } from "bun:test";

import { NO_NAMES } from "@/lib/accounts/account-display";
import { amountCell, amountColumns, isBankingAccount, registerAccounts, registerPager, registerTitle, shownBalance } from "@/lib/register/register";
import { otherAccountCell } from "@/lib/transactions/transaction-rows";

const usd = (number: string) => ({ number, currency: "USD" });
const account = (name: string, type: string | null = null, closedOn: string | null = null) => ({ name, closedOn, metadata: type ? [{ key: "ui-type", value: type }] : [] });

describe("the register's account", () => {
  test("only open balance sheet accounts have one", () => {
    const accounts = [account("Expenses:Rent"), account("Assets:Old", null, "2026-01-01"), account("Liabilities:Card"), account("Assets:Bank")];
    expect(registerAccounts(accounts).map((each) => each.name)).toEqual(["Assets:Bank", "Liabilities:Card"]);
  });

  test("its title by type, else by root; Back To Banking for banks and cards", () => {
    expect(registerTitle(account("Assets:Bank:Checking", "bank"))).toBe("Bank Register");
    expect(registerTitle(account("Liabilities:Visa", "credit-card"))).toBe("Credit Card Register");
    expect(registerTitle(account("Assets:Inventory", "other-current-asset"))).toBe("Asset Register");
    expect(registerTitle(account("Liabilities:Loan"))).toBe("Liability Register");
    expect(registerTitle(account("Equity:Opening-Balances"))).toBe("Equity Register");
    expect([isBankingAccount(account("Assets:Bank", "bank")), isBankingAccount(account("Liabilities:Visa", "credit-card")), isBankingAccount(account("Assets:Bank"))]).toEqual([true, true, false]);
  });

  test("the amount columns as QuickBooks names them", () => {
    expect(amountColumns(account("Assets:Bank", "bank"))).toEqual(["Payment", "Deposit"]);
    expect(amountColumns(account("Liabilities:Visa", "credit-card"))).toEqual(["Charge", "Payment"]);
    expect(amountColumns(account("Liabilities:Loan"))).toEqual(["Increase", "Decrease"]);
    expect(amountColumns(account("Equity:Capital", "equity"))).toEqual(["Increase", "Decrease"]);
  });
});

describe("a row", () => {
  test("a line stored negative goes in the first column, both shown positive", () => {
    expect(amountCell(usd("-30.00"))).toEqual({ column: 0, shown: usd("30") });
    expect(amountCell(usd("120.00"))).toEqual({ column: 1, shown: usd("120.00") });
  });

  test("balances shown as the reports show them", () => {
    expect(shownBalance("Assets:Bank", [usd("1150")])).toEqual([usd("1150")]);
    expect(shownBalance("Liabilities:Visa", [usd("-40.25")])).toEqual([usd("40.25")]);
  });

  test("the other account, or -Split-", () => {
    expect(otherAccountCell(["Expenses:Office"], NO_NAMES)).toBe("Expenses › Office");
    expect(otherAccountCell(["Expenses:Office-Supplies"], new Map([["Expenses:Office-Supplies", "Office & Supplies"]]))).toBe("Expenses › Office & Supplies");
    expect(otherAccountCell(["Expenses:Office", "Expenses:Rent"], NO_NAMES)).toBe("-Split-");
    expect(otherAccountCell([], NO_NAMES)).toBe("");
  });
});

describe("registerPager", () => {
  test("from gl-node's count: the page's offset, the page count, and the old app's range", () => {
    expect(registerPager(1156, 2)).toEqual({ pageIndex: 2, pageCount: 12, offset: 200, range: "201-300 of 1,156" });
    expect(registerPager(1156, 11)).toMatchObject({ offset: 1100, range: "1,101-1,156 of 1,156" });
  });

  test("a page past the end is the last; none is 0", () => {
    expect(registerPager(1156, 40)).toMatchObject({ pageIndex: 11, offset: 1100 });
    expect(registerPager(0, 0)).toEqual({ pageIndex: 0, pageCount: 1, offset: 0, range: "0" });
  });
});
