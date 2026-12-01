/** A fiscal year start as the screen holds it: month 1–12 and day of the month. */
export type FiscalYearStart = { month: number; day: number };

export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;

// February stops at 28: gl-node refuses 02-29, a day not every year has.
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

/** The days a start may fall on in a month (1 to its last day; February to 28). */
export function daysIn(month: number): number {
  return DAYS_IN_MONTH[month - 1] ?? 31;
}

/** gl-node's `MM-DD`, or null for anything else. */
export function readFiscalYearStart(value: string | null | undefined): FiscalYearStart | null {
  const match = /^(\d{2})-(\d{2})$/.exec(value?.trim() ?? "");
  if (!match) return null;
  const month = Number.parseInt(match[1], 10);
  const day = Number.parseInt(match[2], 10);
  if (month < 1 || month > 12 || day < 1 || day > daysIn(month)) return null;
  return { month, day };
}

/** `MM-DD`, as `setFiscalYearStart` takes it. */
export function fiscalYearStartValue(start: FiscalYearStart): string {
  return `${String(start.month).padStart(2, "0")}-${String(start.day).padStart(2, "0")}`;
}

/** *January 1*. */
export function fiscalYearStartText(start: FiscalYearStart): string {
  return `${MONTH_NAMES[start.month - 1]} ${start.day}`;
}

/** A day kept within a month newly chosen (*March 31* → *April 30*). */
export function withMonth(start: FiscalYearStart, month: number): FiscalYearStart {
  return { month, day: Math.min(start.day, daysIn(month)) };
}
