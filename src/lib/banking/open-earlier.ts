import { formatShortDate, type IsoDate } from "@/lib/reports/dates";
import type { InboxCategory } from "@/lib/banking/inbox-categories";

/**
 * Opening accounts earlier from the bank inbox (docs/parity/bank-transactions.md,
 * gl-node 0.8.0's `openAccountEarlier`): which accounts a booking needs that
 * open too late, from which day, and what the dialog asks. Only the inbox
 * imports it, so it loads with the inbox, not with the page.
 */

/** An account a booking needs that opens after the transaction: its full name, how the dialog names it, and the day it opens. */
export type LateAccount = { name: string; label: string; openedOn: IsoDate };

/** The bank side of a booking: the ledger account the bank account imports to, and the day it opens. */
export type BankSide = { name: string; openedOn: IsoDate; /** The name it shows, as its card does. */ label: string };

/**
 * The accounts a booking dated `date` needs open that open after it
 * (gl-node 0.8.0 needs both on the date): the category chosen, then the
 * ledger account the bank account imports to (by the name it shows, as
 * its card does). Empty when both are open.
 */
export function lateAccounts(date: IsoDate, category: InboxCategory | null, bankSide: BankSide | null): LateAccount[] {
  const late: LateAccount[] = [];
  if (category && category.openedOn > date) late.push({ name: category.value, label: category.label, openedOn: category.openedOn });
  if (bankSide && bankSide.openedOn > date) late.push({ name: bankSide.name, label: bankSide.label, openedOn: bankSide.openedOn });
  return late;
}

/** The day to open them from: the oldest of the bank account's rows on *For review*, or the transaction's if older, so one call per account covers the feed. */
export function openingFrom(date: IsoDate, waitingDates: readonly IsoDate[]): IsoDate {
  return waitingDates.reduce((oldest, each) => (each < oldest ? each : oldest), date);
}

/**
 * What the dialog asks (docs/parity/bank-transactions.md): *Open Coding
 * Services earlier?* for one account, *Open these accounts earlier?* for
 * the category and the bank side; each account's opening, the first
 * against the transaction's date, the second *after it too*.
 */
export function openEarlierQuestion(late: readonly LateAccount[], date: IsoDate, from: IsoDate): { title: string; message: string; confirmLabel: string } {
  const [first, ...rest] = late;
  const lines = [`${first.label} opens on ${formatShortDate(first.openedOn)}, after this transaction (${formatShortDate(date)}).`, ...rest.map((account) => `${account.label} opens on ${formatShortDate(account.openedOn)}, after it too.`)];
  return { title: late.length === 1 ? `Open ${first.label} earlier?` : "Open these accounts earlier?", message: lines.join(" "), confirmLabel: `Open from ${formatShortDate(from)}` };
}
