import Big from "big.js";

import type { TransactionEntryFragment } from "@/graphql/generated/ledger/transactions";
import { nameMatches, shownPath, type AccountNames } from "@/lib/accounts/account-display";
import { addAmounts, type Amounts } from "@/lib/money/amounts";
import { formatShortDate } from "@/lib/reports/dates";
import { entryReference } from "@/lib/transactions/entry-metadata";

export type TransactionEntry = TransactionEntryFragment;

/** What a row of the list shows of an entry, one in the books or a deleted one. */
export type ListedEntry = Pick<TransactionEntry, "txid" | "date" | "flag" | "payee" | "narration" | "metadata"> & { postings: readonly Pick<TransactionEntry["postings"][number], "account" | "amount">[] };

const COUNT = new Intl.NumberFormat("en-US");

/** Rows on one page of the list (QuickBooks' lists show 100 at most here). */
export const ROWS_PER_PAGE = 100;

/** Said when an address names an entry the books don't have. */
export const NOT_IN_BOOKS = "This transaction isn't in these books.";

/** A txid as gl-node writes one: 64 hex characters (SHA-256); anything else names no entry, so gl-node isn't asked. */
export function isTxid(value: string): boolean {
  return /^[0-9a-f]{64}$/i.test(value);
}

/** An account as the screen writes it, with the names shown (docs/parity/chart-of-accounts.md, *Names shown*): `Expenses › Office Supplies`. */
export function accountTitle(account: string, names: AccountNames): string {
  return shownPath(names, account);
}

/** A register line's other side: the entry's other account, or *-Split-* when it has several (QuickBooks' *Account* and *Split*). */
export function otherAccountCell(otherAccounts: readonly string[], names: AccountNames): string {
  if (otherAccounts.length === 0) return "";
  return otherAccounts.length === 1 ? accountTitle(otherAccounts[0], names) : "-Split-";
}

/** An entry's row as its checkbox and a refusal name it: `01/02/2026 Shop`. */
export function entryRowName(entry: Pick<TransactionEntry, "date" | "payee" | "narration">): string {
  return `${formatShortDate(entry.date)} ${entry.payee ?? entry.narration ?? ""}`.trim();
}

/** Whether gl-node marks the entry as needing review (flag `!`). */
export function needsReview(entry: ListedEntry): boolean {
  return entry.flag === "!";
}

/**
 * The entry's size, as the list's *Amount*: its debits (the postings
 * above zero) added up, per currency. One entry's postings, from one
 * answer; a balanced entry's credits come to the same.
 */
export function entryAmount(entry: ListedEntry): Amounts {
  return addAmounts(entry.postings.filter((posting) => new Big(posting.amount.number).gt(0)).map((posting) => ({ number: posting.amount.number, currency: posting.amount.currency })));
}

/** The entries whose number, payee, description or an account holds `text`, any case; all for no text. */
export function filterEntries(entries: readonly TransactionEntry[], text: string, names: AccountNames): TransactionEntry[] {
  const wanted = text.trim().toLowerCase();
  if (wanted === "") return [...entries];
  return entries.filter(
    (entry) => [entryReference(entry.metadata), entry.payee ?? "", entry.narration ?? ""].some((value) => value.toLowerCase().includes(wanted)) || entry.postings.some((posting) => nameMatches(names, posting.account, wanted))
  );
}

/** A page (counted from 0) of a list of `total` rows, 100 a page: where it starts, and the pager's words, `1 - 100 of 2,345`. */
export type ListPage = { pageIndex: number; pageCount: number; offset: number; label: string };

/**
 * The page asked for, kept within the list: gl-node's pages (its `total`)
 * and the filter's matches alike.
 */
export function listPage(total: number, pageIndex: number): ListPage {
  const pageCount = Math.max(1, Math.ceil(total / ROWS_PER_PAGE));
  const index = Math.min(Math.max(0, pageIndex), pageCount - 1);
  const offset = index * ROWS_PER_PAGE;
  const label = total === 0 ? "0" : `${COUNT.format(offset + 1)} - ${COUNT.format(Math.min(offset + ROWS_PER_PAGE, total))} of ${COUNT.format(total)}`;
  return { pageIndex: index, pageCount, offset, label };
}

/** A page of rows held in the browser (the filter's matches), with its pager. */
export function pageOf<Row>(rows: readonly Row[], pageIndex: number): ListPage & { rows: Row[] } {
  const page = listPage(rows.length, pageIndex);
  return { ...page, rows: rows.slice(page.offset, page.offset + ROWS_PER_PAGE) };
}
