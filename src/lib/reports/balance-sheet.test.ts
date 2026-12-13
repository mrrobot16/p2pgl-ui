import { describe, expect, test } from "bun:test";

import { addAmounts } from "@/lib/money/amounts";
import { balanceSheetReport } from "@/lib/reports/balance-sheet";
import { NO_NAMES } from "@/lib/accounts/account-display";

const usd = (number: string) => ({ number, currency: "USD" });
const balance = (account: string, number: string) => ({ account, balances: [usd(number)] });

const NO_TYPES = new Map<string, string>();

// gl-node's answer for a small company's books (stored signs).
const answer = {
  at: "2026-12-31",
  exact: true,
  assets: [balance("Assets:Bank", "250.50"), balance("Assets:Bank:Checking", "1000.00")],
  liabilities: [balance("Liabilities:Card", "-40.25")],
  equity: [balance("Equity:Opening-Balances", "-1000.00"), balance("Equity:Net-Income", "-210.25")]
};

describe("balanceSheetReport", () => {
  test("takes gl-node's Equity:Net-Income out of the accounts, as the Net Income row", () => {
    const report = balanceSheetReport([answer], NO_TYPES, NO_NAMES);
    expect(report.equity.nodes.map((node) => node.name)).toEqual(["Equity:Opening-Balances"]);
    expect(report.netIncome).toEqual([[usd("-210.25")]]);
  });

  test("Total for Equity counts Net Income; Liabilities and Equity add up", () => {
    const report = balanceSheetReport([answer], NO_TYPES, NO_NAMES);
    expect(report.totalEquity).toEqual([[usd("-1210.25")]]);
    expect(report.totalLiabilitiesAndEquity).toEqual([[usd("-1250.5")]]);
    expect(report.assets.total).toEqual([[usd("1250.5")]]);
  });

  test("assets, liabilities and equity add up to zero in stored signs (one currency)", () => {
    const report = balanceSheetReport([answer], NO_TYPES, NO_NAMES);
    expect(addAmounts(report.assets.total[0], report.totalLiabilitiesAndEquity[0])).toEqual([usd("0")]);
  });

  test("empty books still have the three sections, with nothing in them", () => {
    const report = balanceSheetReport([{ at: "2025-01-01", exact: true, assets: [], liabilities: [], equity: [] }], NO_TYPES, NO_NAMES);
    expect([report.assets.root, report.liabilities.root, report.equity.root]).toEqual(["Assets", "Liabilities", "Equity"]);
    expect(report.assets.nodes).toEqual([]);
    expect(report.netIncome).toEqual([[]]);
    expect(report.totalLiabilitiesAndEquity).toEqual([[]]);
  });

  test("shows the totals it adds up only when gl-node says the report is exact", () => {
    expect(balanceSheetReport([{ ...answer, exact: false }], NO_TYPES, NO_NAMES).showAddedTotals).toBe(false);
  });

  test("with a fiscal year start: Retained Earnings out of the accounts too, in Total for Equity", () => {
    const split = { ...answer, equity: [balance("Equity:Opening-Balances", "-1000.00"), balance("Equity:Retained-Earnings", "-150.00"), balance("Equity:Net-Income", "-60.25")] };
    const report = balanceSheetReport([split], NO_TYPES, NO_NAMES);
    expect(report.equity.nodes.map((node) => node.name)).toEqual(["Equity:Opening-Balances"]);
    expect(report.retainedEarnings).toEqual([[usd("-150.00")]]);
    expect(report.netIncome).toEqual([[usd("-60.25")]]);
    expect(report.totalEquity).toEqual([[usd("-1210.25")]]);
    expect(addAmounts(report.assets.total[0], report.totalLiabilitiesAndEquity[0])).toEqual([usd("0")]);
  });

  test("without a fiscal year start, no Retained Earnings", () => {
    expect(balanceSheetReport([answer], NO_TYPES, NO_NAMES).retainedEarnings).toEqual([[]]);
  });

  test("columns: each as of its own date, with its own Net Income and totals", () => {
    const march = { at: "2026-03-31", exact: true, assets: [balance("Assets:Bank", "100.00")], liabilities: [], equity: [balance("Equity:Opening-Balances", "-100.00")] };
    const report = balanceSheetReport([march, answer], NO_TYPES, NO_NAMES);
    expect(report.netIncome).toEqual([[], [usd("-210.25")]]);
    expect(report.totalEquity).toEqual([[usd("-100")], [usd("-1210.25")]]);
    expect(report.totalLiabilitiesAndEquity).toEqual([[usd("-100")], [usd("-1250.5")]]);
    expect(report.assets.total).toEqual([[usd("100")], [usd("1250.5")]]);
  });

  test("books with no types have no groups: every account directly under its section", () => {
    const report = balanceSheetReport([answer], NO_TYPES, NO_NAMES);
    expect([report.assets.groups, report.liabilities.groups]).toEqual([[], []]);
    expect(report.assets.nodes.map((node) => node.name)).toEqual(["Assets:Bank"]);
  });

  test("QuickBooks' groups, in its order; the totals still count every account", () => {
    const typed = {
      ...answer,
      assets: [balance("Assets:Checking", "100.00"), balance("Assets:Van", "50.00"), balance("Assets:Stock", "30.00"), balance("Assets:Old", "7.00")],
      liabilities: [balance("Liabilities:Visa", "-10.00"), balance("Liabilities:Bills", "-20.00"), balance("Liabilities:Loan", "-40.00")]
    };
    const types = new Map([
      ["Assets:Van", "fixed-asset"],
      ["Assets:Stock", "other-current-asset"],
      ["Assets:Checking", "bank"],
      ["Liabilities:Visa", "credit-card"],
      ["Liabilities:Bills", "accounts-payable"],
      ["Liabilities:Loan", "long-term-liability"]
    ]);
    const report = balanceSheetReport([typed], types, NO_NAMES);
    const outline = (groups: typeof report.assets.groups): unknown[] => groups.map((group) => [group.label, group.total[0][0].number, ...outline(group.groups)]);
    expect(outline(report.assets.groups)).toEqual([
      ["Current Assets", "130", ["Bank Accounts", "100"], ["Other Current Assets", "30"]],
      ["Fixed Assets", "50"]
    ]);
    expect(report.assets.nodes.map((node) => node.name)).toEqual(["Assets:Old"]);
    expect(report.assets.total).toEqual([[usd("187")]]);
    expect(outline(report.liabilities.groups)).toEqual([
      ["Current Liabilities", "-30", ["Accounts Payable", "-20"], ["Credit Cards", "-10"]],
      ["Long Term Liabilities", "-40"]
    ]);
    expect(report.liabilities.total).toEqual([[usd("-70")]]);
  });
});
