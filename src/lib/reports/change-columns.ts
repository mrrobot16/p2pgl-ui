import Big from "big.js";

import type { Amount, Amounts } from "@/lib/money/amounts";
import type { AccountTreeNode } from "@/lib/reports/account-tree";

/**
 * *Change (%)* figures are kept as amounts whose currency is this mark and
 * the currency they're of (`%USD`), so the table writes them one line per
 * currency beside *Change ($)* and flips their sign with the row's.
 */
export const PERCENT_MARK = "%";

export function isPercent(amount: Amount): boolean {
  return amount.currency.startsWith(PERCENT_MARK);
}

/** The column headings added after a comparison's two columns, as the old app's. */
export const CHANGE_COLUMN_LABELS = ["Change ($)", "Change (%)"] as const;

/**
 * *Change ($)* and *Change (%)* of a figure: the range's less the compared
 * one, per currency (a currency in one only counts 0 in the other), and
 * that change over the compared figure's size, to one decimal. Against a
 * zero base: 0 when both are zero, else 100 the way the figure moved.
 * Decimal arithmetic throughout (docs/plan.md, Report totals: figures of
 * one response may be subtracted).
 */
export function changeFigures(current: Amounts, compared: Amounts): { change: Amount[]; percent: Amount[] } {
  const currencies = [...new Set([...current, ...compared].map((amount) => amount.currency))];
  const valueIn = (list: Amounts, currency: string) => new Big(list.find((amount) => amount.currency === currency)?.number ?? "0");
  const change: Amount[] = [];
  const percent: Amount[] = [];
  for (const currency of currencies) {
    const difference = valueIn(current, currency).minus(valueIn(compared, currency));
    const base = valueIn(compared, currency).abs();
    let ratio: Big;
    if (!base.eq(0)) ratio = difference.div(base).times(100);
    else if (difference.eq(0)) ratio = new Big(0);
    else ratio = new Big(difference.gt(0) ? 100 : -100);
    change.push({ number: difference.toFixed(), currency });
    percent.push({ number: ratio.toFixed(1), currency: `${PERCENT_MARK}${currency}` });
  }
  return { change, percent };
}

/**
 * A compared row's figures (`[range, compared]`) with the two change
 * columns after them; empty change cells when `include` is false (a
 * rounded answer: the change could be off).
 */
export function figuresWithChange(figures: readonly Amounts[], include: boolean): Amount[][] {
  const [current = [], compared = []] = figures;
  if (!include || (current.length === 0 && compared.length === 0)) return [[...current], [...compared], [], []];
  const { change, percent } = changeFigures(current, compared);
  return [[...current], [...compared], change, percent];
}

/** An account tree with the change columns on every node's own figures and totals. */
export function nodesWithChange(nodes: readonly AccountTreeNode[], include: boolean): AccountTreeNode[] {
  return nodes.map((node) => ({
    ...node,
    own: node.own ? figuresWithChange(node.own, include) : null,
    total: figuresWithChange(node.total, include),
    children: nodesWithChange(node.children, include)
  }));
}
