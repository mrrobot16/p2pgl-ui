import Big from "big.js";

import type { InboxEntryFiguresFragment } from "@/graphql/generated/ledger";
import { addAmounts, type Amount, type Amounts } from "@/lib/money/amounts";
import { isoDateOf, type IsoDate } from "@/lib/reports/dates";

export type InboxEntry = InboxEntryFiguresFragment;

/** Rows on a page of the inbox and of Posted, as the old app's. */
export const BANK_ROWS_PER_PAGE = 50;

/** What a bookkeeper chose for a waiting transaction, kept until it's posted: the account and a memo. */
export type InboxDraft = { account: string; memo: string };

/** A waiting transaction's bank account: the bank and Plaid's account id, as a card names them. */
export function sameBankAccount(entry: Pick<InboxEntry, "itemId" | "accountId">, card: { itemId: string; accountId: string }): boolean {
  return entry.itemId === card.itemId && entry.accountId === card.accountId;
}

/** Waiting transactions per bank account (`itemId:accountId`), for the cards' counts. */
export function waitingCounts(entries: readonly InboxEntry[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const entry of entries) counts.set(`${entry.itemId}:${entry.accountId}`, (counts.get(`${entry.itemId}:${entry.accountId}`) ?? 0) + 1);
  return counts;
}

/** A count as the cards write it: 99 at most, then `99+` (the old app's). */
export function countText(count: number): string {
  return count > 99 ? "99+" : String(count);
}

/** Money out, the *Spent* column, or money in, *Received*; amounts are as the bank account's posting carries them (out negative). */
export function spentAndReceived(amount: Amount): { spent: Amount | null; received: Amount | null } {
  const value = new Big(amount.number);
  if (value.lt(0)) return { spent: { number: value.abs().toFixed(), currency: amount.currency }, received: null };
  return { spent: null, received: amount };
}

export type DateFilter = "all" | "last_30_days" | "this_month" | "this_year";

export const DATE_FILTERS: readonly { value: DateFilter; label: string }[] = [
  { value: "all", label: "All dates" },
  { value: "last_30_days", label: "Last 30 days" },
  { value: "this_month", label: "This month" },
  { value: "this_year", label: "This year" }
];

/** The first day a date filter keeps, or null for all dates. */
export function dateFilterStart(filter: DateFilter, today: Date = new Date()): IsoDate | null {
  if (filter === "last_30_days") return isoDateOf(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 30));
  if (filter === "this_month") return isoDateOf(new Date(today.getFullYear(), today.getMonth(), 1));
  if (filter === "this_year") return isoDateOf(new Date(today.getFullYear(), 0, 1));
  return null;
}

export type CategoryFilter = "all" | "categorized" | "uncategorized";

/** Rows that match the search (payee and description, any case) and the date filter. */
export function matching<Row extends { date: string; texts: readonly (string | null)[] }>(rows: readonly Row[], search: string, dateFilter: DateFilter, today: Date = new Date()): Row[] {
  const wanted = search.trim().toLowerCase();
  const start = dateFilterStart(dateFilter, today);
  return rows.filter((row) => (start === null || row.date >= start) && (wanted === "" || row.texts.some((text) => text?.toLowerCase().includes(wanted))));
}

/** The inbox's rows as the filters see them: searchable texts and whether a category was chosen. */
export function pendingRows(entries: readonly InboxEntry[], drafts: Readonly<Record<string, InboxDraft>>) {
  return entries.map((entry) => ({ entry, date: entry.date, texts: [entry.payee, entry.description], categorized: (drafts[entry.transactionId]?.account ?? "") !== "" }));
}

/** A page of rows (counted from 1, as the pager shows it) and its words: `1-50 of 120`, `Page 1 of 3`. */
export function bankPage<Row>(rows: readonly Row[], page: number): { rows: Row[]; page: number; pageCount: number; range: string } {
  const pageCount = Math.max(1, Math.ceil(rows.length / BANK_ROWS_PER_PAGE));
  const current = Math.min(Math.max(1, page), pageCount);
  const start = (current - 1) * BANK_ROWS_PER_PAGE;
  const shown = rows.slice(start, start + BANK_ROWS_PER_PAGE);
  return { rows: shown, page: current, pageCount, range: rows.length === 0 ? "0 of 0" : `${start + 1}-${start + shown.length} of ${rows.length}` };
}

/** The selection bar's words: money out and money in, each counted and added up per currency, or a plain count when it's both. */
export function selectionSummary(entries: readonly InboxEntry[]): { label: string; total: Amounts | null } {
  const out = entries.filter((entry) => new Big(entry.amount.number).lt(0));
  const plural = (count: number) => (count === 1 ? "transaction" : "transactions");
  if (out.length === entries.length) return { label: `${entries.length} money out ${plural(entries.length)}`, total: addAmounts(out.map((entry) => entry.amount)) };
  if (out.length === 0) return { label: `${entries.length} money in ${plural(entries.length)}`, total: addAmounts(entries.map((entry) => entry.amount)) };
  return { label: `${entries.length} ${plural(entries.length)}`, total: null };
}

/** Plural words for the toasts: `1 transaction posted`, `3 transactions posted`. */
export function transactionsWord(count: number): string {
  return count === 1 ? "transaction" : "transactions";
}

/** A Posted row: an entry booked from the bank feed (its `plaid-` link), as seen from the selected ledger account. */
export type PostedRow = { txid: string; date: string; texts: (string | null)[]; payee: string | null; description: string | null; amount: Amounts; other: string | null };

type JournalEntry = { txid: string; date: string; payee: string | null; narration: string | null; links: string[]; postings: { account: string; amount: Amount }[] };

/**
 * The selected account's entries booked from the feed, newest first: its
 * own postings (the bank side) and the account on the other side (null
 * when there are several, *Split*).
 */
export function postedRows(entries: readonly JournalEntry[], ledgerAccount: string): PostedRow[] {
  return entries
    .filter((entry) => entry.links.some((link) => link.startsWith("plaid-")))
    .map((entry) => {
      const own = entry.postings.filter((posting) => posting.account === ledgerAccount);
      const others = [...new Set(entry.postings.filter((posting) => posting.account !== ledgerAccount).map((posting) => posting.account))];
      return {
        txid: entry.txid,
        date: entry.date,
        texts: [entry.payee, entry.narration],
        payee: entry.payee,
        description: entry.narration,
        amount: addAmounts(own.map((posting) => posting.amount)),
        other: others.length === 1 ? others[0] : null
      };
    })
    .reverse();
}
