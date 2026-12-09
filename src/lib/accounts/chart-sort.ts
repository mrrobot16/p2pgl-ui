import Big from "big.js";

import { ACCOUNT_TYPE_LABELS } from "@/lib/accounts/account-type-labels";
import type { ChartRow } from "@/lib/accounts/chart-rows";
import type { Amounts } from "@/lib/money/amounts";

/**
 * The chart's sort (docs/parity/chart-of-accounts.md, step 29): a heading's
 * first click sorts up, the next down, the third goes back to type order.
 */

export const CHART_SORT_COLUMNS = ["name", "type", "detail-type", "currency", "balance", "bank-balance"] as const;
export type ChartSortColumn = (typeof CHART_SORT_COLUMNS)[number];
export type ChartSort = { column: ChartSortColumn; down: boolean };

/** The address's `sort`: `balance` up, `balance-down` down; null for none, or one it doesn't know. */
export function readChartSort(value: string | null): ChartSort | null {
  const column = CHART_SORT_COLUMNS.find((each) => value === each || value === `${each}-down`);
  return column ? { column, down: value !== column } : null;
}

/** What the address keeps of a sort; empty for type order. */
export function chartSortValue(sort: ChartSort | null): string {
  return sort === null ? "" : sort.down ? `${sort.column}-down` : sort.column;
}

/** The sort a click on a column's heading gives. */
export function nextChartSort(sort: ChartSort | null, column: ChartSortColumn): ChartSort | null {
  if (sort?.column !== column) return { column, down: false };
  return sort.down ? null : { column, down: true };
}

function compareText(first: string, second: string): number {
  return first.localeCompare(second);
}

/** By currency, then amount, figure by figure: nothing is converted. */
function compareAmounts(first: Amounts, second: Amounts): number {
  const byCurrency = (amounts: Amounts) => [...amounts].sort((one, other) => compareText(one.currency, other.currency));
  const firstSorted = byCurrency(first);
  const secondSorted = byCurrency(second);
  for (let index = 0; index < Math.min(firstSorted.length, secondSorted.length); index += 1) {
    const one = firstSorted[index];
    const other = secondSorted[index];
    const difference = compareText(one.currency, other.currency) || new Big(one.number).cmp(other.number);
    if (difference !== 0) return difference;
  }
  return firstSorted.length - secondSorted.length;
}

/** Compares what two rows show in a column; a blank is last whichever way it's sorted. */
function compareShown<Value>(first: Value | null, second: Value | null, compare: (first: Value, second: Value) => number, down: boolean): number {
  if (first === null || second === null) return Number(first === null) - Number(second === null);
  return down ? compare(second, first) : compare(first, second);
}

/** The currencies a row shows: `CAD, USD`, or `Any`; null for a heading. */
export function currenciesShown(row: ChartRow): string | null {
  return row.account ? row.account.currencies.join(", ") || "Any" : null;
}

/** Two rows by the sorted column; 0 leaves them in type order. A zero balance with no currency of its own is sorted in `mainCurrency`. */
export function compareChartRows(first: ChartRow, second: ChartRow, { column, down }: ChartSort, mainCurrency: string): number {
  switch (column) {
    case "name":
      return compareShown(first.label, second.label, compareText, down);
    case "type": {
      const label = (row: ChartRow) => (row.listedType ? ACCOUNT_TYPE_LABELS[row.listedType] : null);
      return compareShown(label(first), label(second), compareText, down);
    }
    case "detail-type":
      return compareShown(first.detailType, second.detailType, compareText, down);
    case "currency":
      return compareShown(currenciesShown(first), currenciesShown(second), compareText, down);
    case "balance": {
      const amounts = (row: ChartRow) => (row.balance?.length === 0 ? [{ number: "0", currency: row.zeroCurrency ?? mainCurrency }] : row.balance);
      return compareShown(amounts(first), amounts(second), compareAmounts, down);
    }
    case "bank-balance": {
      const amounts = (row: ChartRow) => (row.bankBalances.length === 0 ? null : row.bankBalances.map((each) => each.amount));
      return compareShown(amounts(first), amounts(second), compareAmounts, down);
    }
  }
}
