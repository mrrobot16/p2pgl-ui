import { isoDateOf, type IsoDate } from "@/lib/reports/dates";
import type { DateRange } from "@/lib/reports/report-period";

/**
 * The *Display columns by* choices. *Total only* is the default (plan
 * question 6); the old app's Customer, Employee, Product/Service, Vendor
 * and Days were inert and are left out (docs/parity/reports.md).
 */
export const COLUMNS_BY_OPTIONS = [
  { value: "total_only", label: "Total only" },
  { value: "weeks", label: "Weeks" },
  { value: "months", label: "Months" },
  { value: "quarter", label: "Quarter" },
  { value: "years", label: "Years" }
] as const;

export type ColumnsBy = (typeof COLUMNS_BY_OPTIONS)[number]["value"];

export const DEFAULT_COLUMNS_BY = "total_only" satisfies ColumnsBy;

/** The most period columns a report shows: gl-node takes 120 periods in one question, and *Total* is one. */
export const MAXIMUM_PERIOD_COLUMNS = 119;

const MILLISECONDS_PER_DAY = 86_400_000;

/** One period column: its days, both ends included, and its heading. */
export type ColumnPeriod = { from: IsoDate; to: IsoDate; label: string };

const MONTH_AND_DAY = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const MONTH_AND_YEAR = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric" });

function localDate(value: IsoDate): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function isColumnsBy(value: string | null): value is ColumnsBy {
  return COLUMNS_BY_OPTIONS.some((option) => option.value === value);
}

/** `displayColumnsBy` in the address; missing or unknown is *Total only*. */
export function readColumnsBy(parameters: URLSearchParams): ColumnsBy {
  const requested = parameters.get("displayColumnsBy");
  return isColumnsBy(requested) ? requested : DEFAULT_COLUMNS_BY;
}

/** The address's query for the choice; the default leaves it out. */
export function columnsByQuery(columnsBy: ColumnsBy): string {
  return columnsBy === DEFAULT_COLUMNS_BY ? "" : `displayColumnsBy=${columnsBy}`;
}

/** Each period's first day and heading, and the day after it ends. */
function nextPeriod(start: Date, columnsBy: Exclude<ColumnsBy, "total_only">): { label: string; end: Date } {
  const year = start.getFullYear();
  const month = start.getMonth();
  switch (columnsBy) {
    case "weeks":
      return { label: MONTH_AND_DAY.format(start), end: new Date(year, month, start.getDate() + 6) };
    case "months":
      return { label: MONTH_AND_YEAR.format(start), end: new Date(year, month + 1, 0) };
    case "quarter":
      return { label: `Q${Math.floor(month / 3) + 1} ${year}`, end: new Date(year, month + 3, 0) };
    case "years":
      return { label: String(year), end: new Date(year, 11, 31) };
  }
}

/** Where the first period starts: weeks at the range's first day (as the old app), the others on the calendar. */
function firstStart(rangeStart: Date, columnsBy: Exclude<ColumnsBy, "total_only">): Date {
  const year = rangeStart.getFullYear();
  switch (columnsBy) {
    case "weeks":
      return rangeStart;
    case "months":
      return new Date(year, rangeStart.getMonth(), 1);
    case "quarter":
      return new Date(year, Math.floor(rangeStart.getMonth() / 3) * 3, 1);
    case "years":
      return new Date(year, 0, 1);
  }
}

/**
 * The period columns across a range, clipped to it at both edges (months
 * from January 15 start their first column on the 15th), at most
 * {@link MAXIMUM_PERIOD_COLUMNS}. None for *Total only*, for a range open
 * at either end (*All dates*: the books' first and last days aren't known
 * here), or one that ends before it starts: the report shows its one
 * column, as the old app did.
 */
export function columnPeriods(range: DateRange, columnsBy: ColumnsBy): ColumnPeriod[] {
  if (columnsBy === "total_only" || range.from === null || range.to === null || range.from > range.to) return [];
  const rangeStart = localDate(range.from);
  const rangeEnd = localDate(range.to);
  const periods: ColumnPeriod[] = [];
  let start = firstStart(rangeStart, columnsBy);
  while (start <= rangeEnd && periods.length < MAXIMUM_PERIOD_COLUMNS) {
    const { label, end } = nextPeriod(start, columnsBy);
    periods.push({ from: isoDateOf(start < rangeStart ? rangeStart : start), to: isoDateOf(end > rangeEnd ? rangeEnd : end), label });
    start = new Date(end.getFullYear(), end.getMonth(), end.getDate() + 1);
  }
  return periods;
}

/** How many columns a whole range takes, past the limit too; counted, not built: a range can run to thousands of years. */
function periodCount(from: IsoDate, to: IsoDate, columnsBy: Exclude<ColumnsBy, "total_only">): number {
  const [fromYear, fromMonth] = from.split("-").map(Number);
  const [toYear, toMonth] = to.split("-").map(Number);
  switch (columnsBy) {
    case "weeks":
      return Math.floor((Date.parse(to) - Date.parse(from)) / MILLISECONDS_PER_DAY / 7) + 1;
    case "months":
      return (toYear - fromYear) * 12 + toMonth - fromMonth + 1;
    case "quarter":
      return (toYear - fromYear) * 4 + Math.floor((toMonth - 1) / 3) - Math.floor((fromMonth - 1) / 3) + 1;
    case "years":
      return toYear - fromYear + 1;
  }
}

const UNIT_NAMES = { weeks: "week", months: "month", quarter: "quarter", years: "year" } as const;

/**
 * What the report says when a range needs more columns than it shows;
 * null when every one is there. `withTotal`: a *Total* column follows them.
 */
export function columnLimitNote({ from, to }: DateRange, columnsBy: ColumnsBy, withTotal: boolean): string | null {
  if (columnsBy === "total_only" || from === null || to === null || from > to) return null;
  const count = periodCount(from, to, columnsBy);
  if (count <= MAXIMUM_PERIOD_COLUMNS) return null;
  const unit = UNIT_NAMES[columnsBy];
  return `Showing the first ${MAXIMUM_PERIOD_COLUMNS} of ${count.toLocaleString("en-US")} ${unit}s. ${withTotal ? "Total covers the whole range. " : ""}Choose a shorter period to see every ${unit}.`;
}

/** Joins parts of a query (`reportPeriod=…`, `displayColumnsBy=…`), leaving out empty ones. */
export function joinQuery(...parts: string[]): string {
  return parts.filter((part) => part !== "").join("&");
}
