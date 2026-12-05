import { formatShortDate, type IsoDate } from "@/lib/reports/dates";

/**
 * What a waiting transaction can be booked to (docs/parity/bank-transactions.md,
 * *Match/Categorize*): the open Income and Expenses accounts, each with the
 * day it opens, so a row older than that day can't choose it.
 */

/** A category: the account's full name, its label without the root, the root beside it, and the day it opens. */
export type InboxCategory = { value: string; label: string; rightLabel: string; openedOn: IsoDate };

/** A category as one row's list shows it: greyed with the day it opens when that's after the row's date. */
export type RowCategory = { value: string; label: string; rightLabel: string; disabled: boolean };

/** The open Income and Expenses accounts, by name. */
export function inboxCategories(accounts: readonly { name: string; openedOn: IsoDate; closedOn: string | null }[]): InboxCategory[] {
  return accounts
    .filter((account) => account.closedOn === null && /^(Income|Expenses)(:|$)/.test(account.name))
    .map((account) => ({ value: account.name, label: account.name.split(":").slice(1).join(" › ") || account.name, rightLabel: account.name.split(":")[0], openedOn: account.openedOn }))
    .sort((first, second) => first.value.localeCompare(second.value));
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
 * transaction (`ACCOUNT_NOT_OPEN`, a choice kept from before), *Coding
 * Services opens on 12/02/2026, after this transaction (09/07/2026).* in
 * place of gl-node's *Validation: Account … not open at …*; otherwise
 * gl-node's words.
 */
export function bookingRefusal(booking: { code?: string | null; message?: string | null }, date: IsoDate, account: string, categories: readonly InboxCategory[]): string {
  const category = categories.find((each) => each.value === account);
  if (booking.code === "ACCOUNT_NOT_OPEN" && category && category.openedOn > date) {
    return `${category.label} opens on ${formatShortDate(category.openedOn)}, after this transaction (${formatShortDate(date)}).`;
  }
  return booking.message ?? booking.code ?? "Not posted.";
}
