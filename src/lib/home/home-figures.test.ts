import { describe, expect, test } from "bun:test";

import { cashPeriods, comparedDates, comparisonWords, greeting, homeCurrencies } from "@/lib/home/home-figures";

const NO_DATES = { from: null, to: null };

test("the greeting follows the hour and uses the first name", () => {
  expect([0, 11, 12, 17, 18, 23].map((hour) => greeting(hour, "Ana Lopez"))).toEqual([
    "Good morning, Ana!",
    "Good morning, Ana!",
    "Good afternoon, Ana!",
    "Good afternoon, Ana!",
    "Good evening, Ana!",
    "Good evening, Ana!"
  ]);
  expect(greeting(9, null)).toBe("Good morning!");
  expect(greeting(9, "  ")).toBe("Good morning!");
});

describe("the comparison", () => {
  const range = { from: "2026-03-01", to: "2026-03-31" };

  test("its dates", () => {
    expect(comparedDates(range, "last_year", NO_DATES)).toEqual({ from: "2025-03-01", to: "2025-03-31" });
    expect(comparedDates(range, "period_before", NO_DATES)).toEqual({ from: "2026-01-29", to: "2026-02-28" });
    expect(comparedDates(range, "custom", { from: "2024-01-01", to: "2024-06-30" })).toEqual({ from: "2024-01-01", to: "2024-06-30" });
    expect(comparedDates(range, "none", NO_DATES)).toBeNull();
  });

  test("none for an open-ended period, but with dates of its own", () => {
    expect(comparedDates(NO_DATES, "last_year", NO_DATES)).toBeNull();
    expect(comparedDates({ from: "2026-01-01", to: null }, "period_before", NO_DATES)).toBeNull();
    expect(comparedDates(NO_DATES, "custom", range)).toEqual(range);
    expect(comparedDates(range, "custom", { from: "2024-01-01", to: null })).toBeNull();
  });

  test("its words", () => {
    expect(comparisonWords("last_year", null)).toBe("from last year");
    expect(comparisonWords("period_before", null)).toBe("from the period before");
    expect(comparisonWords("custom", { from: "2024-01-01", to: "2024-06-30" })).toBe("from January 1-June 30, 2024");
  });
});

const row = (account: string, number: string, currency = "USD") => ({ account, balances: [{ number, currency }] });

test("the currencies: the one the most accounts have figures in first, then by name, the cash chart's last", () => {
  const answer = {
    incomeStatements: [
      { exact: true, income: [row("Income:Sales", "-5", "EUR")], expenses: [row("Expenses:Rent", "5", "EUR"), row("Expenses:Old", "0", "GBP")], net: [] },
      // The same account in the period compared with counts once.
      { exact: true, income: [row("Income:Sales", "-5", "USD")], expenses: [], net: [] }
    ],
    balanceSheet: { exact: true, assets: [row("Assets:Bank", "5", "USD")], liabilities: [row("Liabilities:Card", "-5", "USD")] }
  };
  expect(homeCurrencies(answer, [[{ number: "5", currency: "AUD" }], [{ number: "0", currency: "CAD" }]])).toEqual(["USD", "EUR", "AUD"]);
  expect(homeCurrencies(null, [[{ number: "5", currency: "AUD" }]])).toEqual(["AUD"]);
  expect(homeCurrencies(null, [])).toEqual([]);
});

test("the cash chart's periods: 11 whole months, then this one to today", () => {
  const periods = cashPeriods(new Date(2026, 2, 31));
  expect(periods).toHaveLength(12);
  expect(periods[0]).toEqual({ from: "2025-04-01", to: "2025-04-30" });
  expect(periods[10]).toEqual({ from: "2026-02-01", to: "2026-02-28" });
  expect(periods[11]).toEqual({ from: "2026-03-01", to: "2026-03-31" });
  expect(cashPeriods(new Date(2026, 2, 5))[11]).toEqual({ from: "2026-03-01", to: "2026-03-05" });
});
