import { formatShortDate, type IsoDate } from "@/lib/reports/dates";

/**
 * What a waiting transaction can be booked to (docs/parity/bank-transactions.md,
 * *Match/Categorize*): every open account but the one the bank account
 * imports to (QuickBooks' *All accounts*: an owner's contribution to Equity,
 * a loan, a transfer to another bank), each with the day it opens, so a row
 * older than that day can't choose it without opening it earlier.
 */

/** A category: the account's full name, its label without the root, the root beside it, and the day it opens. */
export type InboxCategory = { value: string; label: string; rightLabel: string; openedOn: IsoDate };

/** A category as one row's list shows it: greyed with the day it opens when that's after the row's date. */
export type RowCategory = { value: string; label: string; rightLabel: string; disabled: boolean };

// Income and Expenses first, then the balance sheet; any other root after, by name.
const ROOT_ORDER = ["Income", "Expenses", "Assets", "Liabilities", "Equity"];

function rootRank(name: string): number {
  const rank = ROOT_ORDER.indexOf(name.split(":")[0]);
  return rank === -1 ? ROOT_ORDER.length : rank;
}

/** Every open account but `bankSide` (the one the bank account imports to), grouped by root, Income and Expenses first, by name within each. */
export function inboxCategories(accounts: readonly { name: string; openedOn: IsoDate; closedOn: string | null }[], bankSide: string | null = null): InboxCategory[] {
  return accounts
    .filter((account) => account.closedOn === null && account.name !== bankSide)
    .map((account) => ({ value: account.name, label: account.name.split(":").slice(1).join(" › ") || account.name, rightLabel: account.name.split(":")[0], openedOn: account.openedOn }))
    .sort((first, second) => rootRank(first.value) - rootRank(second.value) || first.value.localeCompare(second.value));
}

/**
 * The categories for a row of `date`: an account that opens after it says
 * *Opens 12/02/2026* on its right. It's greyed (gl-node would refuse it,
 * `ACCOUNT_NOT_OPEN`) unless the key may open it earlier
 * (`openAccountEarlier`, gl-node 0.8.0), when choosing it asks first.
 */
export function rowCategories(categories: readonly InboxCategory[], date: IsoDate, canOpenEarlier = false): RowCategory[] {
  return categories.map((category) => {
    const opensLater = category.openedOn > date;
    return { value: category.value, label: category.label, rightLabel: opensLater ? `Opens ${formatShortDate(category.openedOn)}` : category.rightLabel, disabled: opensLater && !canOpenEarlier };
  });
}

/**
 * What a refused booking says: for an account that opens after the
 * transaction (`ACCOUNT_NOT_OPEN`), the account chosen, whatever its type,
 * or the one the bank account imports to (named by its last part, as its
 * card is): *Coding Services opens on 12/02/2026, after this transaction
 * (09/07/2026).* in place of gl-node's *Validation: Account … not open at
 * …*; otherwise gl-node's words.
 */
export function bookingRefusal(
  booking: { code?: string | null; message?: string | null },
  date: IsoDate,
  account: string,
  categories: readonly InboxCategory[],
  bankSide: { name: string; openedOn: IsoDate } | null = null
): string {
  if (booking.code === "ACCOUNT_NOT_OPEN") {
    const category = categories.find((each) => each.value === account);
    const late = category && category.openedOn > date ? { label: category.label, openedOn: category.openedOn } : bankSide && bankSide.openedOn > date ? { label: bankSide.name.split(":").at(-1) ?? bankSide.name, openedOn: bankSide.openedOn } : null;
    if (late) return `${late.label} opens on ${formatShortDate(late.openedOn)}, after this transaction (${formatShortDate(date)}).`;
  }
  return booking.message ?? booking.code ?? "Not posted.";
}
