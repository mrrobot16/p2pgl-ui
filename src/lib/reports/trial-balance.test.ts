import Big from "big.js";
import { describe, expect, test } from "bun:test";

import { addAmounts } from "@/lib/money/amounts";
import { formatLongDate, isIsoDate, todayIsoDate } from "@/lib/reports/dates";
import { trialBalanceReport } from "@/lib/reports/trial-balance";
import { NO_NAMES } from "@/lib/accounts/account-display";

// gl-node's answer for a small company's books, one account holding euros too.
const usd = (number: string) => ({ number, currency: "USD" });
const eur = (number: string) => ({ number, currency: "EUR" });
const answer = {
  at: "2026-12-31",
  exact: true,
  totalDebits: [eur("80"), usd("1290.75")],
  totalCredits: [eur("80"), usd("1290.75")],
  rows: [
    { account: "Assets:Bank", debits: [usd("250.50")], credits: [] },
    { account: "Assets:Bank:Checking", debits: [eur("80"), usd("1000.00")], credits: [] },
    { account: "Equity:Opening-Balances", debits: [], credits: [eur("80"), usd("1000.00")] },
    { account: "Expenses:Office:Supplies", debits: [usd("40.25")], credits: [] },
    { account: "Income:Sales", debits: [], credits: [usd("250.50")] },
    { account: "Liabilities:Card", debits: [], credits: [usd("40.25")] }
  ]
};

describe("trialBalanceReport", () => {
  test("sections in order, each with its debit and credit totals per currency", () => {
    const report = trialBalanceReport(answer, NO_NAMES);
    expect(report.sections.map((section) => [section.root, section.total])).toEqual([
      ["Assets", [[usd("1250.5"), eur("80")], []]],
      ["Liabilities", [[], [usd("40.25")]]],
      ["Equity", [[], [eur("80"), usd("1000")]]],
      ["Income", [[], [usd("250.5")]]],
      ["Expenses", [[usd("40.25")], []]]
    ]);
  });

  test("the sections add up to gl-node's own totals, currency by currency", () => {
    const report = trialBalanceReport(answer, NO_NAMES);
    // Exact decimals, written the same way (`1290.75` and `1290.750` alike).
    const byCurrency = (amounts: { number: string; currency: string }[]) => Object.fromEntries(amounts.map((amount) => [amount.currency, new Big(amount.number).toFixed()]));
    expect(byCurrency(addAmounts(...report.sections.map((section) => section.total[0])))).toEqual(byCurrency(report.totalDebits));
    expect(byCurrency(addAmounts(...report.sections.map((section) => section.total[1])))).toEqual(byCurrency(report.totalCredits));
  });

  test("names each figure's currency; an account's other side is empty", () => {
    const report = trialBalanceReport(answer, NO_NAMES);
    expect(report.totalDebits).toEqual([eur("80"), usd("1290.75")]);
    expect(report.sections[0].nodes[0].own).toEqual([[usd("250.50")], []]);
  });

  test("shows the totals it adds up only when gl-node says the report is exact", () => {
    expect(trialBalanceReport(answer, NO_NAMES).showAddedTotals).toBe(true);
    expect(trialBalanceReport({ ...answer, exact: false }, NO_NAMES).showAddedTotals).toBe(false);
  });
});

describe("dates", () => {
  test("today is the person's own calendar day", () => {
    expect(todayIsoDate(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });

  test("only real dates written YYYY-MM-DD count", () => {
    expect(isIsoDate("2028-02-29")).toBe(true);
    expect(isIsoDate("2026-02-29")).toBe(false);
    expect(isIsoDate("2026-13-01")).toBe(false);
    expect(isIsoDate("26-1-1")).toBe(false);
    expect(isIsoDate(null)).toBe(false);
  });

  test("a long date reads as the old app's", () => {
    expect(formatLongDate("2026-11-27")).toBe("November 27, 2026");
  });
});
