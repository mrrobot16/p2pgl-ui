import Big from "big.js";

import type { ClassifyInput } from "@/graphql/generated/ledger/bank-inbox";
import type { InboxEntryFiguresFragment } from "@/graphql/generated/ledger/banking";
import { addAmounts, type Amount, type Amounts } from "@/lib/money/amounts";
import { PROJECT_KEY, lineProject, takesProject } from "@/lib/projects/projects";
import { formatShortDate, isoDateOf, type IsoDate } from "@/lib/reports/dates";
import type { BankChange } from "@/lib/transactions/bank-change";

export type InboxEntry = InboxEntryFiguresFragment;

/** Rows on a page of the inbox and of Posted, as the old app's. */
export const BANK_ROWS_PER_PAGE = 50;

/** What a bookkeeper chose for a waiting transaction, kept until it's posted: the account, a memo, and the category line's project ("" for none). */
export type InboxDraft = { account: string; memo: string; project: string };

export const EMPTY_DRAFT: InboxDraft = { account: "", memo: "", project: "" };

/**
 * A draft given another category. Its project stays only on an income or
 * expense account (docs/parity/projects.md): another clears it; no
 * category leaves it for the one chosen next.
 */
export function draftWithCategory(draft: InboxDraft | undefined, account: string): InboxDraft {
  const current = draft ?? EMPTY_DRAFT;
  return { ...current, account, project: account === "" || takesProject(account) ? current.project : "" };
}

/**
 * A waiting transaction as gl-node books it to its draft's category, with
 * the memo as the narration. A project goes on the category's line, which
 * `account` alone can't carry: gl-node takes a line's keys only in a
 * split's `lines`, so it's sent as a split of one line for the bank's
 * whole amount, which books the same entry.
 */
export function classifyItem(entry: Pick<InboxEntry, "transactionId" | "amount">, draft: InboxDraft): ClassifyInput {
  const narration = draft.memo.trim() || null;
  if (draft.project === "" || !takesProject(draft.account)) return { transactionId: entry.transactionId, account: draft.account, narration };
  return { transactionId: entry.transactionId, lines: [{ account: draft.account, amount: entry.amount.number, metadata: [{ key: PROJECT_KEY, value: draft.project }] }], narration };
}

/** A waiting transaction's bank account: the bank and Plaid's account id, as a card names them. */
export function sameBankAccount(entry: Pick<InboxEntry, "itemId" | "accountId">, card: { itemId: string; accountId: string }): boolean {
  return entry.itemId === card.itemId && entry.accountId === card.accountId;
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
export function selectionSummary(entries: readonly { amount: Amount }[]): { label: string; total: Amounts | null } {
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

/**
 * What *Undo* on Excluded says (the old app's words, and gl-node's for a
 * refusal): how many went back to Pending and how many couldn't, or that
 * none did; nothing when nothing was answered.
 */
export function restoreMessage(restored: number, refusals: readonly string[]): { variant: "success" | "error"; title: string; description?: string } | null {
  if (restored > 0) {
    return { variant: "success", title: `${restored} ${transactionsWord(restored)} moved back to Pending`, ...(refusals.length > 0 ? { description: `${refusals.length} couldn't be moved back: ${refusals[0]}` } : {}) };
  }
  return refusals.length > 0 ? { variant: "error", title: "Nothing was moved back", description: refusals[0] } : null;
}

/** A Posted row: an entry booked from the bank feed (its `plaid-` link), as seen from the selected ledger account. */
export type PostedRow = {
  txid: string;
  date: string;
  texts: (string | null)[];
  payee: string | null;
  description: string | null;
  amount: Amounts;
  other: string | null;
  /** The projects of the lines on the other side, each once, by id (docs/parity/projects.md, part 5). */
  projects: string[];
  bankChange: BankChange | null;
};

/** A Posted row as its checkbox, its *Undo* and a refusal name it: `01/02/2026 Shop`. */
export function postedRowName(row: Pick<PostedRow, "date" | "payee" | "description">): string {
  return `${formatShortDate(row.date)} ${row.payee ?? row.description ?? ""}`.trim();
}

type FeedEntry = {
  txid: string;
  date: string;
  payee: string | null;
  narration: string | null;
  bankChange: BankChange | null;
  postings: { account: string; amount: Amount; metadata?: readonly { key: string; value: string }[] | null }[];
};

/**
 * The selected account's entries booked from the feed, in gl-node's order
 * (newest first, `journalPage(linkPrefix: "plaid-", newestFirst: true)`):
 * its own postings (the bank side), the account on the other side (null
 * when there are several, *Split*), the projects its lines there carry
 * (each line's own key), and what the bank did to it since
 * (gl-node 0.10.0, docs/parity/editing.md part 1b).
 */
export function postedRows(entries: readonly FeedEntry[], ledgerAccount: string): PostedRow[] {
  return entries.map((entry) => {
    const own = entry.postings.filter((posting) => posting.account === ledgerAccount);
    const otherLines = entry.postings.filter((posting) => posting.account !== ledgerAccount);
    const others = [...new Set(otherLines.map((posting) => posting.account))];
    return {
      txid: entry.txid,
      date: entry.date,
      texts: [entry.payee, entry.narration],
      payee: entry.payee,
      description: entry.narration,
      amount: addAmounts(own.map((posting) => posting.amount)),
      other: others.length === 1 ? others[0] : null,
      projects: [...new Set(otherLines.map((posting) => lineProject(posting.metadata)).filter((project) => project !== ""))],
      bankChange: entry.bankChange
    };
  });
}

/** An Excluded row: the transaction as it waited, or null when gl-node kept none (no date, description or amount, and no *Undo*). */
export type ExcludedRow = { transactionId: string; entry: InboxEntry | null; date: string; texts: (string | null)[] };

/** The excluded transactions as the search sees them, in gl-node's order (the latest excluded first). */
export function excludedRows(excluded: readonly { transactionId: string; transaction: InboxEntry | null }[]): ExcludedRow[] {
  return excluded.map(({ transactionId, transaction }) => ({ transactionId, entry: transaction, date: transaction?.date ?? "", texts: transaction ? [transaction.payee, transaction.description] : [] }));
}
