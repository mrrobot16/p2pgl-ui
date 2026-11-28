import { isoDateOf, type IsoDate } from "@/lib/reports/dates";
import type { DateRange } from "@/lib/reports/report-period";

/**
 * The *Compare to* choices the old app acted on. *Select Period* (none) is
 * the default; the old app's Custom period, % of Row, % of Column, % of
 * Expense and % of Income were inert and are left out
 * (docs/parity/reports.md).
 */
export const COMPARE_TO_OPTIONS = [
  { value: "none", label: "Select Period" },
  { value: "previous_year", label: "Previous Year" },
  { value: "previous_period", label: "Previous Period" },
  { value: "year_to_date", label: "Year-to-date" },
  { value: "previous_year_to_date", label: "Previous year-to-date" }
] as const;

export type CompareTo = (typeof COMPARE_TO_OPTIONS)[number]["value"];

export const DEFAULT_COMPARE_TO = "none" satisfies CompareTo;

/** The period a report is compared with, and its column's heading (the old app's). */
export type CompareRange = { from: IsoDate; to: IsoDate; label: string };

function isCompareTo(value: string | null): value is CompareTo {
  return COMPARE_TO_OPTIONS.some((option) => option.value === value);
}

/** `compareTo` in the address; missing or unknown is none. */
export function readCompareTo(parameters: URLSearchParams): CompareTo {
  const requested = parameters.get("compareTo");
  return isCompareTo(requested) ? requested : DEFAULT_COMPARE_TO;
}

/** The address's query for the choice; the default leaves it out. */
export function compareToQuery(compareTo: CompareTo): string {
  return compareTo === DEFAULT_COMPARE_TO ? "" : `compareTo=${compareTo}`;
}

function localDate(value: IsoDate): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

/**
 * The same day a year earlier. **changed:** February 29 becomes February
 * 28 (the old app's moved on to March 1, so last year's February ran into
 * March).
 */
function yearEarlier(value: IsoDate): IsoDate {
  const date = localDate(value);
  const lastDayThen = new Date(date.getFullYear() - 1, date.getMonth() + 1, 0).getDate();
  return isoDateOf(new Date(date.getFullYear() - 1, date.getMonth(), Math.min(date.getDate(), lastDayThen)));
}

function daysBefore(value: IsoDate, days: number): IsoDate {
  const date = localDate(value);
  return isoDateOf(new Date(date.getFullYear(), date.getMonth(), date.getDate() - days));
}

/**
 * The period to compare a range with, as the old app worked it out:
 * - Previous Year: the same days a year earlier;
 * - Previous Period: as many days, ending the day before the range starts;
 * - Year-to-date: January 1 of the range's last year to its last day;
 * - Previous year-to-date: the same, a year earlier.
 * None for *Select Period*, or for a range open at either end (the old
 * app's too).
 */
export function compareRange(range: DateRange, compareTo: CompareTo): CompareRange | null {
  const { from, to } = range;
  if (compareTo === "none" || from === null || to === null) return null;
  switch (compareTo) {
    case "previous_year":
      return { from: yearEarlier(from), to: yearEarlier(to), label: "Previous Year" };
    case "previous_period": {
      const days = Math.round((localDate(to).getTime() - localDate(from).getTime()) / 86_400_000) + 1;
      return { from: daysBefore(from, days), to: daysBefore(to, days), label: "Previous Period" };
    }
    case "year_to_date":
      return { from: `${to.slice(0, 4)}-01-01`, to, label: "Year-to-Date" };
    case "previous_year_to_date": {
      const earlierTo = yearEarlier(to);
      return { from: `${earlierTo.slice(0, 4)}-01-01`, to: earlierTo, label: "Prior Year-to-Date" };
    }
  }
}
