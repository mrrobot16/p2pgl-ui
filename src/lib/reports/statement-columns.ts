import { formatDateRange, formatLongDate, type IsoDate } from "@/lib/reports/dates";
import { compareRange, compareToQuery, readCompareTo, type CompareTo } from "@/lib/reports/report-compare";
import { columnLimitNote, columnPeriods, columnsByQuery, joinQuery, readColumnsBy, type ColumnsBy } from "@/lib/reports/report-columns";
import { EARLIEST_DATE, LATEST_DATE, periodQuery, readPeriodFilter, type PeriodFilter } from "@/lib/reports/report-period";

/** The filters a statement (Profit and Loss, Balance Sheet) takes, all kept in the address. */
export type StatementFilters = { period: PeriodFilter; columnsBy: ColumnsBy; compareTo: CompareTo };

export function readStatementFilters(parameters: URLSearchParams, today: Date = new Date()): StatementFilters {
  return { period: readPeriodFilter(parameters, today), columnsBy: readColumnsBy(parameters), compareTo: readCompareTo(parameters) };
}

/** The address's query for the filters; defaults are left out. */
export function statementQuery(filters: StatementFilters): string {
  return joinQuery(periodQuery(filters.period), columnsByQuery(filters.columnsBy), compareToQuery(filters.compareTo));
}

/**
 * What a statement asks gl-node for, one report per column, and how its
 * card heads them. `compared`: the two columns are a comparison, which the
 * screen follows with *Change ($)* and *Change (%)*. `limitNote`: said when
 * the range needs more period columns than are shown.
 */
export type StatementColumns<Column> = { columns: Column[]; labels: string[]; dateLine: string; compared?: boolean; limitNote: string | null };

/**
 * The Profit and Loss's columns. By periods: one per period, then *Total*,
 * gl-node's report for the whole range (never the columns added up).
 * Compared: the range, then the period it's compared with (the old app's
 * headings). Otherwise one *Total*. Columns win over a comparison when
 * both are set, as in the old app. An open end takes in everything in the
 * books on that side.
 */
export function profitAndLossColumns({ period, columnsBy, compareTo }: StatementFilters): StatementColumns<{ from: IsoDate; to: IsoDate }> {
  const { from, to } = period.range;
  const whole = { from: from ?? EARLIEST_DATE, to: to ?? LATEST_DATE };
  const dateLine = formatDateRange(from, to);
  const periods = columnPeriods(period.range, columnsBy);
  if (periods.length > 0) {
    return { columns: [...periods.map((column) => ({ from: column.from, to: column.to })), whole], labels: [...periods.map((column) => column.label), "Total"], dateLine, limitNote: columnLimitNote(period.range, columnsBy, true) };
  }
  const compared = compareRange(period.range, compareTo);
  if (compared) return { columns: [whole, { from: compared.from, to: compared.to }], labels: [dateLine, compared.label], dateLine, compared: true, limitNote: null };
  return { columns: [whole], labels: ["Total"], dateLine, limitNote: null };
}

/**
 * The Balance Sheet's columns: as of the range's last day (open-ended, as
 * of everything in the books). By periods: as of each period's last day,
 * with no *Total* (a balance isn't added across dates). Compared: as of
 * the range's last day and the compared period's.
 */
export function balanceSheetColumns({ period, columnsBy, compareTo }: StatementFilters): StatementColumns<{ at: IsoDate }> {
  const { from, to } = period.range;
  const periods = columnPeriods(period.range, columnsBy);
  if (periods.length > 0) {
    return { columns: periods.map((column) => ({ at: column.to })), labels: periods.map((column) => column.label), dateLine: formatDateRange(from, to), limitNote: columnLimitNote(period.range, columnsBy, false) };
  }
  const asOf = to ? `As of ${formatLongDate(to)}` : "All dates";
  const compared = compareRange(period.range, compareTo);
  if (compared && to) {
    return { columns: [{ at: to }, { at: compared.to }], labels: [asOf, `As of ${formatLongDate(compared.to)}`], dateLine: asOf, compared: true, limitNote: null };
  }
  return { columns: [{ at: to ?? LATEST_DATE }], labels: ["Total"], dateLine: asOf, limitNote: null };
}
