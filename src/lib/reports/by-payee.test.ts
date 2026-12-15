import { describe, expect, test } from "bun:test";

import { NO_NAMES } from "@/lib/accounts/account-display";
import { byPayeeReport, findPayeeFigure, openableKeys } from "@/lib/reports/by-payee";

const usd = (number: string) => ({ number, currency: "USD" });
const eur = (number: string) => ({ number, currency: "EUR" });
type Figures = { account: string; balances: { number: string; currency: string }[] };
const figures = (account: string, ...balances: { number: string; currency: string }[]): Figures => ({ account, balances });
const group = (value: string | null, income: Figures[], expenses: Figures[], exact = true) => ({ value, exact, income, expenses });

const BOOKS = {
  // As gl-node lists them: by value in character order, the entries without a payee last.
  groups: [
    group("AMAZON", [], [figures("Expenses:Office:Supplies", usd("20.00"))]),
    group("Acme", [figures("Income:Sales", usd("-900.00"))], []),
    group("Amazon", [], [figures("Expenses:Office:Supplies", usd("180.00")), figures("Expenses:Software", usd("300.00"))]),
    group("Globex", [figures("Income:Sales", usd("-5000.10"))], [figures("Expenses:Fees", usd("30.00"))]),
    group(null, [], [figures("Expenses:Fees", usd("7000.00"))])
  ],
  total: {
    exact: true,
    income: [figures("Income:Sales", usd("-5900.10"))],
    expenses: [figures("Expenses:Fees", usd("7030.00")), figures("Expenses:Office:Supplies", usd("200.00")), figures("Expenses:Software", usd("300.00"))],
    net: [usd("-1629.90")]
  }
};

describe("byPayeeReport", () => {
  test("a payee's row in each section it has, the largest first as shown, No payee last however large", () => {
    const report = byPayeeReport(BOOKS, NO_NAMES);
    expect(report.sections.map((section) => [section.key, section.payees.map((payee) => [payee.label, payee.total])])).toEqual([
      ["Income", [["Globex", [usd("-5000.1")]], ["Acme", [usd("-900")]]]],
      ["Expenses", [["Amazon", [usd("480")]], ["Globex", [usd("30")]], ["AMAZON", [usd("20")]], ["No payee", [usd("7000")]]]]
    ]);
    expect(report.sections.map((section) => section.total)).toEqual([[usd("-5900.1")], [usd("7530")]]);
    expect(report.net).toEqual([usd("-1629.90")]);
    expect(report.empty).toBe(false);
  });

  test("a payee's accounts by their path under the root, the largest first", () => {
    const [, expenses] = byPayeeReport(BOOKS, new Map([["Expenses:Office", "The Office"]])).sections;
    expect(expenses.payees[0].accounts.map((account) => [account.label, account.figures])).toEqual([
      ["Software", [usd("300.00")]],
      ["The Office › Supplies", [usd("180.00")]]
    ]);
  });

  test("several currencies: by the one most payees have, those without it after, then by the next", () => {
    const report = byPayeeReport(
      {
        groups: [
          group("Berlin", [], [figures("Expenses:Travel", eur("900.00"))]),
          group("Boston", [], [figures("Expenses:Travel", usd("50.00"), eur("1.00"))]),
          group("Denver", [], [figures("Expenses:Travel", usd("75.00"))]),
          group("Madrid", [], [figures("Expenses:Travel", eur("1000.00"))]),
          group("Reno", [], [figures("Expenses:Travel", usd("50.00"))]),
          group("Salem", [], [figures("Expenses:Travel", usd("-5.00"))])
        ],
        total: { exact: true, income: [], expenses: [figures("Expenses:Travel", usd("170.00"), eur("1901.00"))], net: [usd("-170.00"), eur("-1901.00")] }
      },
      NO_NAMES
    );
    expect(report.sections[1].payees.map((payee) => payee.label)).toEqual(["Denver", "Boston", "Reno", "Salem", "Madrid", "Berlin"]);
  });

  test("accounts at zero are left out, and a payee with nothing else; one whose accounts cancel out stays", () => {
    const report = byPayeeReport(
      {
        groups: [group("Returned", [], [figures("Expenses:Office", usd("0.00"))]), group("Moved", [], [figures("Expenses:Office", usd("-5.00")), figures("Expenses:Travel", usd("5.00"))])],
        total: { exact: true, income: [], expenses: [figures("Expenses:Office", usd("-5.00")), figures("Expenses:Travel", usd("5.00"))], net: [usd("0.00")] }
      },
      NO_NAMES
    );
    expect(report.sections[1].payees.map((payee) => [payee.label, payee.total])).toEqual([["Moved", [usd("0")]]]);
    expect(report.sections[0]).toMatchObject({ payees: [], total: [], emptyNote: "No income this period." });
  });

  test("where gl-node rounded, no total is added up; the payees that are exact keep theirs", () => {
    const [acme, ...others] = [BOOKS.groups[1], BOOKS.groups[0]];
    const report = byPayeeReport({ groups: [{ ...acme, exact: false }, ...others], total: { ...BOOKS.total, exact: false } }, NO_NAMES);
    expect(report.exact).toBe(false);
    expect(report.sections.map((section) => [section.total, section.payees[0].total])).toEqual([
      [null, null],
      [null, [usd("20")]]
    ]);
  });

  test("nothing in the period", () => {
    const report = byPayeeReport({ groups: [], total: { exact: true, income: [], expenses: [], net: [] } }, NO_NAMES);
    expect(report.empty).toBe(true);
  });
});

describe("openableKeys", () => {
  test("both sections and every payee, a payee in both once in each", () => {
    expect(openableKeys(byPayeeReport(BOOKS, NO_NAMES))).toEqual(["Income", "Income/Globex", "Income/Acme", "Expenses", "Expenses/Amazon", "Expenses/Globex", "Expenses/AMAZON", "Expenses/"]);
  });
});

describe("findPayeeFigure", () => {
  const report = byPayeeReport(BOOKS, NO_NAMES);

  test("a payee's figure: every account behind it in that section, and its total", () => {
    const found = findPayeeFigure(report, { payeeKey: "Expenses/Amazon", account: null });
    expect(found?.accounts.map((account) => account.name)).toEqual(["Expenses:Software", "Expenses:Office:Supplies"]);
    expect(found?.total).toEqual([usd("480")]);
  });

  test("an account's figure under a payee: that account only", () => {
    const found = findPayeeFigure(report, { payeeKey: "Expenses/Amazon", account: "Expenses:Software" });
    expect(found?.accounts.map((account) => account.name)).toEqual(["Expenses:Software"]);
    expect(found?.total).toEqual([usd("300.00")]);
  });

  test("a payee or account the report no longer has", () => {
    expect(findPayeeFigure(report, { payeeKey: "Income/Amazon", account: null })).toBeNull();
    expect(findPayeeFigure(report, { payeeKey: "Expenses/Amazon", account: "Expenses:Fees" })).toBeNull();
  });
});
