import type { Amount } from "@/lib/money/amounts";
import { formatAmount } from "@/lib/money/format-amount";
import { formatShortDate } from "@/lib/reports/dates";

// When the bank changes a posted transaction (docs/parity/editing.md, part
// 1b): the bank may later send it with another date or amount, or withdraw
// it. The books don't change by themselves; gl-node 0.10.0 marks the entry
// (`bankChange`, on the server with the banks only), and following the bank
// means deleting it.

/** What the bank did, as gl-node gives it: `CHANGED` with its date and amount now, or `REMOVED`. */
export type BankChange = { kind: "CHANGED" | "REMOVED"; date: string | null; amount: Amount | null };

/** The bank's date and amount now: `12/03/2026, -$45.10`. */
function bankHasNow(change: BankChange): string {
  return [change.date === null ? null : formatShortDate(change.date), change.amount === null ? null : formatAmount(change.amount)].filter((part) => part !== null).join(", ");
}

/**
 * The note in the transaction's window: what the bank has now and what was
 * posted (the entry's date and its bank line's amount), or that the bank
 * withdrew it.
 */
export function bankChangeNote(change: BankChange, posted: { date: string; amount: Amount | null }): string {
  if (change.kind === "REMOVED") return "Your bank withdrew this transaction. It's still in your books.";
  const wasPosted = [formatShortDate(posted.date), posted.amount === null ? null : formatAmount(posted.amount)].filter((part) => part !== null).join(", ");
  return `Your bank changed this transaction: now ${bankHasNow(change)}. It was posted as ${wasPosted}.`;
}

/** The badge on a register row and a *Posted* row, and its tooltip. */
export function bankChangeBadge(change: BankChange): { label: string; tooltip: string } {
  if (change.kind === "REMOVED") return { label: "Removed by bank", tooltip: "Your bank withdrew it." };
  return { label: "Changed by bank", tooltip: `Your bank now has ${bankHasNow(change)}.` };
}

/** The bank's line of an entry from the bank feed (gl-node's `bankLine`): its amount, or null when it has none. */
export function bankLineAmount(postings: readonly { bankLine: boolean; amount: Amount }[]): Amount | null {
  return postings.find((posting) => posting.bankLine)?.amount ?? null;
}

/** Bank Transactions' header: how many posted entries the bank changed or withdrew, of every bank; nothing at 0. */
export function bankChangedText(count: number): string | null {
  return count > 0 ? `${count} changed by your bank` : null;
}

/** The Transactions list's *Changed by bank*, with none. */
export const NO_BANK_CHANGES = "No transactions changed by your bank.";

/** The *Posted* tab showing only the entries the bank changed, with none. */
export const NO_POSTED_BANK_CHANGES = "No posted transactions changed by your bank.";
