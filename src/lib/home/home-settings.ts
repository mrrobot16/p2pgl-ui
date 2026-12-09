import { isIsoDate, type IsoDate } from "@/lib/reports/dates";
import { DEFAULT_REPORT_PERIOD, REPORT_PERIODS, presetRange, type DateRange, type PeriodFilter } from "@/lib/reports/report-period";

/**
 * How a person keeps Home (docs/parity/home.md, *Customize*): which parts
 * show and in what order, and the period, comparison and currency. Kept in
 * this browser per company and person; on the server once gl-node can hold
 * it outside the ledger (docs/api-gaps.md item 25).
 */

export type HomeActionKey = "expense" | "deposit" | "check" | "journal-entry" | "account";
export type HomeCardKey = "profit-and-loss" | "expenses" | "bank-accounts" | "cash-flow";
export type HomeItemKey = HomeActionKey | HomeCardKey;
export type HomePartKey = "shortcuts" | "create-actions" | "glance";

export type HomeItem = { key: HomeItemKey; shown: boolean };
/** A part of the page, moved as one, with what's in it in order. */
export type HomePart = { key: HomePartKey; shown: boolean; items: readonly HomeItem[] };

export const HOME_LABELS: Record<HomePartKey | HomeItemKey, string> = {
  shortcuts: "Shortcuts",
  "create-actions": "Create actions",
  glance: "Business at a glance",
  expense: "Record expense",
  deposit: "Add bank deposit",
  check: "Write check",
  "journal-entry": "Journal entry",
  account: "Add account",
  "profit-and-loss": "Profit & loss",
  expenses: "Expenses",
  "bank-accounts": "Bank accounts",
  "cash-flow": "Cash flow"
};

const STANDARD_ITEMS: Record<HomePartKey, readonly HomeItemKey[]> = {
  shortcuts: [],
  "create-actions": ["expense", "deposit", "check", "journal-entry", "account"],
  glance: ["profit-and-loss", "expenses", "bank-accounts", "cash-flow"]
};

export const STANDARD_PARTS: readonly HomePart[] = (["shortcuts", "create-actions", "glance"] as const).map((key) => ({
  key,
  shown: true,
  items: STANDARD_ITEMS[key].map((item) => ({ key: item, shown: true }))
}));

export const HOME_COMPARISONS = [
  { value: "last_year", label: "Same dates last year" },
  { value: "period_before", label: "Period before" },
  { value: "custom", label: "Custom dates" },
  { value: "none", label: "No comparison" }
] as const;
export type HomeComparison = (typeof HOME_COMPARISONS)[number]["value"];

export type HomeSettings = {
  parts: readonly HomePart[];
  period: PeriodFilter;
  compareTo: HomeComparison;
  /** The dates compared with, for *Custom dates*. */
  compareDates: DateRange;
  /** The currency chosen; null until one is. */
  currency: string | null;
};

/** Home as it starts, on `today`. */
export function standardSettings(today: Date = new Date()): HomeSettings {
  return {
    parts: STANDARD_PARTS,
    period: { period: DEFAULT_REPORT_PERIOD, range: presetRange(DEFAULT_REPORT_PERIOD, today) },
    compareTo: "last_year",
    compareDates: { from: null, to: null },
    currency: null
  };
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function records(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.map(record) : [];
}

/**
 * Kept entries in their kept order: one this version doesn't know, or a
 * second of the same, is dropped, and one added since goes at the end.
 */
function keptEntries<Key extends string>(kept: readonly Record<string, unknown>[], known: readonly Key[]): { key: Key; shown: boolean; kept: Record<string, unknown> }[] {
  const entries = new Map<Key, { key: Key; shown: boolean; kept: Record<string, unknown> }>();
  for (const entry of kept) {
    const key = known.find((candidate) => candidate === entry.key);
    if (key !== undefined && !entries.has(key)) entries.set(key, { key, shown: entry.shown !== false, kept: entry });
  }
  for (const key of known) if (!entries.has(key)) entries.set(key, { key, shown: true, kept: {} });
  return [...entries.values()];
}

function keptDate(value: unknown): IsoDate | null {
  return typeof value === "string" && isIsoDate(value) ? value : null;
}

function keptRange(value: unknown): DateRange {
  const range = record(value);
  return { from: keptDate(range.from), to: keptDate(range.to) };
}

/** The settings kept as `text`; whatever can't be read is as it starts. A preset's days are `today`'s, never the kept ones. */
export function readSettings(text: string | null, today: Date = new Date()): HomeSettings {
  const standard = standardSettings(today);
  let kept: Record<string, unknown>;
  try {
    kept = record(JSON.parse(text ?? "{}"));
  } catch {
    return standard;
  }
  const keptPeriod = record(kept.period);
  const period = REPORT_PERIODS.find((choice) => choice.value === keptPeriod.period)?.value ?? DEFAULT_REPORT_PERIOD;
  return {
    parts: keptEntries(
      records(kept.parts),
      STANDARD_PARTS.map((part) => part.key)
    ).map((part) => ({ key: part.key, shown: part.shown, items: keptEntries(records(part.kept.items), STANDARD_ITEMS[part.key]).map(({ key, shown }) => ({ key, shown })) })),
    period: { period, range: period === "custom" ? keptRange(keptPeriod.range) : presetRange(period, today) },
    compareTo: HOME_COMPARISONS.find((choice) => choice.value === kept.compareTo)?.value ?? standard.compareTo,
    compareDates: keptRange(kept.compareDates),
    currency: typeof kept.currency === "string" && kept.currency !== "" ? kept.currency : null
  };
}

/** Where this browser keeps them: per company and person (the operator key has no person). */
export function settingsStorageKey(companyIdentifier: string, userId: string | null): string {
  return `newgl:home:${companyIdentifier}:${userId ?? "operator"}`;
}

/** `entries` with the one at `key` moved one place among those `listed` (what the key can't use isn't listed, and is stepped over). */
export function moved<Entry extends { key: string }>(entries: readonly Entry[], key: string, step: -1 | 1, listed: (entry: Entry) => boolean): Entry[] {
  const index = entries.findIndex((entry) => entry.key === key);
  let target = index + step;
  while (target >= 0 && target < entries.length && !listed(entries[target])) target += step;
  if (index === -1 || target < 0 || target >= entries.length) return [...entries];
  const rest = entries.filter((entry) => entry.key !== key);
  return [...rest.slice(0, target), entries[index], ...rest.slice(target)];
}
