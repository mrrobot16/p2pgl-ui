import Big from "big.js";

import type { HomeQuery } from "@/graphql/generated/ledger/home";
import type { HomeComparison } from "@/lib/home/home-settings";
import type { Amounts } from "@/lib/money/amounts";
import { formatDateRange, isoDateOf, type IsoDate } from "@/lib/reports/dates";
import { compareRange } from "@/lib/reports/report-compare";
import type { DateRange } from "@/lib/reports/report-period";

// What Home works out before its cards (docs/parity/home.md); a period's own figures are in `period-figures.ts`, which loads with the cards.

/** *Good morning* before 12, *Good afternoon* before 18, then *Good evening*; with the first name, when the key has one. */
export function greeting(hour: number, name: string | null): string {
  const words = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const firstName = name?.trim().split(/\s+/)[0] ?? "";
  return firstName === "" ? `${words}!` : `${words}, ${firstName}!`;
}

/** The dates a period is compared with; null for none, and for a period open at either end (but with *Custom dates*). */
export function comparedDates(range: DateRange, compareTo: HomeComparison, customDates: DateRange): { from: IsoDate; to: IsoDate } | null {
  if (compareTo === "none") return null;
  if (compareTo === "custom") return customDates.from !== null && customDates.to !== null ? { from: customDates.from, to: customDates.to } : null;
  const compared = compareRange(range, compareTo === "last_year" ? "previous_year" : "previous_period");
  return compared === null ? null : { from: compared.from, to: compared.to };
}

/** What a change is from: `from last year`. */
export function comparisonWords(compareTo: HomeComparison, dates: { from: IsoDate; to: IsoDate } | null): string {
  if (compareTo === "last_year") return "from last year";
  if (compareTo === "period_before") return "from the period before";
  return dates === null ? "" : `from ${formatDateRange(dates.from, dates.to)}`;
}

/** An amount of `list` in one currency, zero without one. */
export function numberIn(list: Amounts, currency: string): string {
  return list.find((amount) => amount.currency === currency)?.number ?? "0";
}

/**
 * The currencies the menu offers, the one the most accounts have figures
 * in first, then by name. The cash chart's own come after: its answer is
 * another, and mustn't change the currency a card started on.
 */
export function homeCurrencies(answer: Pick<HomeQuery, "incomeStatements" | "balanceSheet"> | null, cash: readonly Amounts[]): string[] {
  const accounts = new Map<string, Set<string>>();
  const rows = [
    ...(answer?.incomeStatements ?? []).flatMap((statement) => [...statement.income, ...statement.expenses]),
    ...(answer?.balanceSheet ? [...answer.balanceSheet.assets, ...answer.balanceSheet.liabilities] : [])
  ];
  for (const row of rows) {
    for (const amount of row.balances) {
      if (new Big(amount.number).eq(0)) continue;
      accounts.set(amount.currency, (accounts.get(amount.currency) ?? new Set()).add(row.account));
    }
  }
  for (const amount of cash.flat()) if (!new Big(amount.number).eq(0) && !accounts.has(amount.currency)) accounts.set(amount.currency, new Set());
  return [...accounts].sort(([first, firstAccounts], [second, secondAccounts]) => secondAccounts.size - firstAccounts.size || first.localeCompare(second)).map(([currency]) => currency);
}

const MONTH_COUNT = 12;

/** The cash chart's periods: each of the last 11 months, and this one to today. Each starts with its month. */
export function cashPeriods(today: Date = new Date()): { from: IsoDate; to: IsoDate }[] {
  return Array.from({ length: MONTH_COUNT }, (unused, index) => {
    const month = today.getMonth() - (MONTH_COUNT - 1 - index);
    const last = index === MONTH_COUNT - 1 ? today : new Date(today.getFullYear(), month + 1, 0);
    return { from: isoDateOf(new Date(today.getFullYear(), month, 1)), to: isoDateOf(last) };
  });
}
