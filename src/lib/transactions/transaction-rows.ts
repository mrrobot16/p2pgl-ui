import Big from "big.js";

import type { TransactionEntryFragment } from "@/graphql/generated/ledger/transactions";
import { addAmounts, type Amounts } from "@/lib/money/amounts";
import { entryReference } from "@/lib/transactions/entry-metadata";

export type TransactionEntry = TransactionEntryFragment;

const COUNT = new Intl.NumberFormat("en-US");

/** Rows on one page of the list (QuickBooks' lists show 100 at most here). */
export const ROWS_PER_PAGE = 100;

/** An account as the screen writes it: `Expenses › Office › Rent`. */
export function accountTitle(account: string): string {
  return account.split(":").join(" › ");
}

/** Newest first: gl-node's oldest-first list reversed, so entries of one day come in its order, reversed. */
export function newestFirst(entries: readonly TransactionEntry[]): TransactionEntry[] {
  return [...entries].reverse();
}

/** Whether gl-node marks the entry as needing review (flag `!`). */
export function needsReview(entry: TransactionEntry): boolean {
  return entry.flag === "!";
}

/**
 * The entry's size, as the list's *Amount*: its debits (the postings
 * above zero) added up, per currency. One entry's postings, from one
 * answer; a balanced entry's credits come to the same.
 */
export function entryAmount(entry: TransactionEntry): Amounts {
  return addAmounts(entry.postings.filter((posting) => new Big(posting.amount.number).gt(0)).map((posting) => ({ number: posting.amount.number, currency: posting.amount.currency })));
}

/** The entries whose number, payee, description or an account holds `text`, any case; all for no text. */
export function filterEntries(entries: readonly TransactionEntry[], text: string): TransactionEntry[] {
  const wanted = text.trim().toLowerCase();
  if (wanted === "") return [...entries];
  return entries.filter((entry) => [entryReference(entry.metadata), entry.payee ?? "", entry.narration ?? "", ...entry.postings.map((posting) => posting.account)].some((value) => value.toLowerCase().includes(wanted)));
}

/** A page of rows (counted from 0) and the pager's words: `1 - 100 of 2,345`. */
export function pageOf<Row>(rows: readonly Row[], pageIndex: number): { rows: Row[]; pageIndex: number; pageCount: number; label: string } {
  const pageCount = Math.max(1, Math.ceil(rows.length / ROWS_PER_PAGE));
  const index = Math.min(Math.max(0, pageIndex), pageCount - 1);
  const start = index * ROWS_PER_PAGE;
  const shown = rows.slice(start, start + ROWS_PER_PAGE);
  const label = rows.length === 0 ? "0" : `${COUNT.format(start + 1)} - ${COUNT.format(start + shown.length)} of ${COUNT.format(rows.length)}`;
  return { rows: shown, pageIndex: index, pageCount, label };
}
