import { describe, expect, test } from "bun:test";

import { cashFlowReport, netIncomeAddress } from "@/lib/reports/cash-flows";
import { endsBeforeItStarts } from "@/lib/reports/report-period";
import { profitAndLossColumns, readStatementFilters } from "@/lib/reports/statement-columns";
import { NO_NAMES } from "@/lib/accounts/account-display";

const usd = (number: string) => ({ number, currency: "USD" });
const euro = (number: string) => ({ number, currency: "EUR" });
const balance = (account: string, number: string) => ({ account, balances: [usd(number)] });

// gl-node's answer for a year: net income 5,000, 500 of it not in cash yet, a van bought, a loan taken.
const answer = {
  exact: true,
  netIncome: [usd("5000.00")],
  operating: [balance("Assets:Receivable:Smith", "-800.00"), balance("Liabilities:Visa", "300.00")],
  operatingTotal: [usd("4500.00")],
  investing: [balance("Assets:Van", "-2000.00")],
  investingTotal: [usd("-2000.00")],
  financing: [balance("Liabilities:Loan", "1000.00")],
  financingTotal: [usd("1000.00")],
  netChange: [usd("3500.00")],
  cashAtStart: [usd("1500.00")],
  cashAtEnd: [usd("5000.00")]
};

describe("cashFlowReport", () => {
  test("nests each section's accounts, adds up the adjustments, and keeps gl-node's own totals", () => {
    const report = cashFlowReport([answer], NO_NAMES);
    expect(report.adjustments.nodes.map((node) => node.name)).toEqual(["Assets:Receivable", "Liabilities:Visa"]);
    expect(report.adjustments.total).toEqual([[usd("-500")]]);
    expect(report.operatingTotal).toEqual([[usd("4500.00")]]);
    expect([report.netChange, report.cashAtStart, report.cashAtEnd]).toEqual([[[usd("3500.00")]], [[usd("1500.00")]], [[usd("5000.00")]]]);
    expect([report.showAddedTotals, report.addsUp]).toEqual([true, true]);
  });

  test("a period with nothing in it keeps its sections, and adds up", () => {
    const empty = { exact: true, netIncome: [], operating: [], operatingTotal: [], investing: [], investingTotal: [], financing: [], financingTotal: [], netChange: [], cashAtStart: [], cashAtEnd: [] };
    const report = cashFlowReport([answer, empty], NO_NAMES);
    expect(report.investing.nodes[0].own).toEqual([[usd("-2000.00")], []]);
    expect(report.addsUp).toBe(true);
    expect(cashFlowReport([empty], NO_NAMES).financing.nodes).toEqual([]);
  });

  test("the sections are checked against the change in cash per column and per currency", () => {
    // $100 became €90: the dollars' difference is never set against the euros'.
    const converted = { ...answer, netChange: [usd("3400.00"), euro("90.00")] };
    expect(cashFlowReport([converted], NO_NAMES).addsUp).toBe(false);
    expect(cashFlowReport([answer, converted], NO_NAMES).addsUp).toBe(false);
    expect(cashFlowReport([{ ...answer, netChange: [usd("3500.00"), euro("0.00")] }], NO_NAMES).addsUp).toBe(true);
    expect(cashFlowReport([{ ...answer, netChange: [usd("3500.0000001")] }], NO_NAMES).addsUp).toBe(false);
  });

  test("a rounded answer hides the totals added up here, and its rounding isn't taken for a difference", () => {
    const rounded = { ...answer, exact: false, netChange: [usd("3500.0000001")] };
    expect(cashFlowReport([rounded], NO_NAMES).showAddedTotals).toBe(false);
    expect(cashFlowReport([rounded], NO_NAMES).addsUp).toBe(true);
    expect(cashFlowReport([{ ...rounded, netChange: [usd("3400.00")] }], NO_NAMES).addsUp).toBe(false);
  });
});

test("a range ends before it starts only with both dates set", () => {
  expect(endsBeforeItStarts({ from: "2026-02-01", to: "2026-01-31" })).toBe(true);
  expect(endsBeforeItStarts({ from: "2026-02-01", to: "2026-02-01" })).toBe(false);
  expect(endsBeforeItStarts({ from: "2026-02-01", to: null })).toBe(false);
  expect(endsBeforeItStarts({ from: null, to: null })).toBe(false);
});

test("Net Income leads to the Profit and Loss for its column: the period chosen for the whole range, else its own dates", () => {
  const addresses = (query: string) => {
    const filters = readStatementFilters(new URLSearchParams(query), new Date(2026, 1, 10));
    return profitAndLossColumns(filters).columns.map((column) => netIncomeAddress(column, filters));
  };
  expect(addresses("")).toEqual(["/app/reports/profit-loss"]);
  expect(addresses("reportPeriod=all_dates")).toEqual(["/app/reports/profit-loss?reportPeriod=all_dates"]);
  expect(addresses("reportPeriod=custom&to=2026-01-31")).toEqual(["/app/reports/profit-loss?reportPeriod=custom&to=2026-01-31"]);
  expect(addresses("displayColumnsBy=months")).toEqual([
    "/app/reports/profit-loss?reportPeriod=custom&from=2026-01-01&to=2026-01-31",
    "/app/reports/profit-loss?reportPeriod=custom&from=2026-02-01&to=2026-02-10",
    "/app/reports/profit-loss"
  ]);
});
