import Big from "big.js";

import type { HomeQuery } from "@/graphql/generated/ledger/home";
import { numberIn } from "@/lib/home/home-figures";
import { linesFromColumns, statementSection } from "@/lib/reports/account-tree";
import type { AccountNames } from "@/lib/accounts/account-display";

// What *Profit & loss* and *Expenses* show (docs/parity/home.md), worked out from one answer's rows with exact decimals.

export type IncomeStatement = NonNullable<HomeQuery["incomeStatements"]>[number];

export type Change = { direction: "up" | "down" | "none"; percent: string };

/** How far a figure moved from the one compared with, in whole percents (`<1%` for less); null when that one is zero: nothing to compare. */
export function changeFrom(current: string, compared: string): Change | null {
  const base = new Big(compared).abs();
  if (base.eq(0)) return null;
  const difference = new Big(current).minus(compared);
  if (difference.eq(0)) return { direction: "none", percent: "0%" };
  const percent = difference.abs().div(base).times(100);
  const whole = percent.lt(1) ? "<1" : percent.toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return { direction: difference.gt(0) ? "up" : "down", percent: `${whole}%` };
}

export type ExpenseSlice = { key: string; label: string; number: string };

export type PeriodFigures = {
  /** gl-node's own net. */
  net: string;
  /** Null when gl-node rounded a figure: sums of rounded figures could be off. */
  sums: { income: string; expenses: string; slices: ExpenseSlice[] } | null;
  /** Nothing in this currency in the period. */
  empty: boolean;
};

const LARGEST_COUNT = 5;

/** One period in one currency: the net, Income, Expenses, and the five largest top-level expense accounts with *Other* for the rest. */
export function periodFigures(statement: IncomeStatement, currency: string, names: AccountNames): PeriodFigures {
  const net = numberIn(statement.net, currency);
  const rows = [...statement.income, ...statement.expenses];
  const empty = new Big(net).eq(0) && rows.every((row) => new Big(numberIn(row.balances, currency)).eq(0));
  if (!statement.exact) return { net, sums: null, empty };
  const income = statementSection("Income", linesFromColumns([statement.income]), 1, names);
  const expenses = statementSection("Expenses", linesFromColumns([statement.expenses]), 1, names);
  const total = new Big(numberIn(expenses.total[0], currency));
  const largest = expenses.nodes
    .map((node) => ({ key: node.name, label: node.label, number: numberIn(node.total[0], currency) }))
    .filter((slice) => new Big(slice.number).gt(0))
    .sort((first, second) => new Big(second.number).cmp(first.number) || first.label.localeCompare(second.label))
    .slice(0, LARGEST_COUNT);
  // What's left, refunded accounts included, so the list adds up to the total.
  const other = largest.reduce((left, slice) => left.minus(slice.number), total);
  return {
    net,
    sums: {
      income: new Big(numberIn(income.total[0], currency)).times(-1).toFixed(),
      expenses: total.toFixed(),
      slices: other.eq(0) ? largest : [...largest, { key: "other", label: "Other", number: other.toFixed() }]
    },
    empty
  };
}
