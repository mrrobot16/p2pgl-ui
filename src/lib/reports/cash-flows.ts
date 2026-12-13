import Big from "big.js";

import type { CashFlowsQuery } from "@/graphql/generated/ledger/cash-flows";
import { addAmounts, negateAmounts, type Amount, type Amounts } from "@/lib/money/amounts";
import { linesFromColumns, statementSection, type AccountFigures, type ReportSection } from "@/lib/reports/account-tree";
import type { IsoDate } from "@/lib/reports/dates";
import { EARLIEST_DATE, LATEST_DATE, periodQuery, type DateRange } from "@/lib/reports/report-period";
import type { StatementFilters } from "@/lib/reports/statement-columns";
import type { AccountNames } from "@/lib/accounts/account-display";

type CashFlowColumn = CashFlowsQuery["cashFlowStatements"][number];

/**
 * The statement's figures, per column. Every figure is the cash it brought
 * in (money out is negative), so none is flipped to show it.
 */
export type CashFlowReport = {
  netIncome: Amount[][];
  /** The operating accounts; their total is added up here, as gl-node's `operatingTotal` has net income in it. */
  adjustments: ReportSection;
  investing: ReportSection;
  financing: ReportSection;
  /** gl-node's own totals. */
  operatingTotal: Amount[][];
  investingTotal: Amount[][];
  financingTotal: Amount[][];
  netChange: Amount[][];
  cashAtStart: Amount[][];
  cashAtEnd: Amount[][];
  /** Whether the screen may show totals it adds up itself; false when gl-node rounded a figure in any column. */
  showAddedTotals: boolean;
  /** False when a column's three sections differ from its change in cash, in any currency. */
  addsUp: boolean;
};

// A column gl-node rounded can be off by less than this without anything being wrong in the books.
const ROUNDING_SLACK = "0.005";

function columnAddsUp(column: CashFlowColumn): boolean {
  const difference = addAmounts(column.operatingTotal, column.investingTotal, column.financingTotal, negateAmounts(column.netChange));
  return difference.every((amount) => (column.exact ? new Big(amount.number).eq(0) : new Big(amount.number).abs().lt(ROUNDING_SLACK)));
}

/** gl-node's statements of cash flows, one per column, as the screen's sections. */
export function cashFlowReport(columns: CashFlowsQuery["cashFlowStatements"], names: AccountNames): CashFlowReport {
  const section = (root: string, pick: (column: CashFlowColumn) => readonly AccountFigures[]) => statementSection(root, linesFromColumns(columns.map(pick)), columns.length, names);
  const figures = (pick: (column: CashFlowColumn) => Amounts): Amount[][] => columns.map((column) => [...pick(column)]);
  return {
    netIncome: figures((column) => column.netIncome),
    adjustments: section("adjustments", (column) => column.operating),
    investing: section("investing", (column) => column.investing),
    financing: section("financing", (column) => column.financing),
    operatingTotal: figures((column) => column.operatingTotal),
    investingTotal: figures((column) => column.investingTotal),
    financingTotal: figures((column) => column.financingTotal),
    netChange: figures((column) => column.netChange),
    cashAtStart: figures((column) => column.cashAtStart),
    cashAtEnd: figures((column) => column.cashAtEnd),
    showAddedTotals: columns.every((column) => column.exact),
    addsUp: columns.every(columnAddsUp)
  };
}

/** A range that ends before it starts: gl-node refuses one here (`INVALID_PERIOD`), so it's never asked. */
export function endsBeforeItStarts({ from, to }: DateRange): boolean {
  return from !== null && to !== null && from > to;
}

/**
 * The Profit and Loss for a column's dates, where its *Net Income* leads.
 * The whole range keeps the period chosen (*This year to date*); any other
 * column is a custom one.
 */
export function netIncomeAddress(column: { from: IsoDate; to: IsoDate }, { period }: StatementFilters): string {
  const { from, to } = period.range;
  const isWhole = column.from === (from ?? EARLIEST_DATE) && column.to === (to ?? LATEST_DATE);
  const query = periodQuery(isWhole ? period : { period: "custom", range: column });
  return query === "" ? "/app/reports/profit-loss" : `/app/reports/profit-loss?${query}`;
}
