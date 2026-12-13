import { accountNames, shownPathUnderRoot } from "@/lib/accounts/account-display";
import { ACCOUNT_METADATA_KEYS } from "@/lib/accounts/metadata-keys";
import type { BankSide } from "@/lib/banking/open-earlier";
import { formatShortDate, type IsoDate } from "@/lib/reports/dates";

/**
 * What a waiting transaction can be booked to (docs/parity/bank-transactions.md,
 * *Match/Categorize*): every open account but the one the bank account
 * imports to (QuickBooks' *All accounts*: an owner's contribution to Equity,
 * a loan, a transfer to another bank), each with the day it opens, so a row
 * older than that day can't choose it without opening it earlier.
 */

/**
 * A category: the account's full name, its label without the root, its root, the type the app recorded
 * for it (`ui-type`; null for one made outside the app), and the day it opens. The type is named in
 * the row's list (src/lib/banking/row-categories.ts), which loads with the inbox.
 */
export type InboxCategory = { value: string; label: string; rightLabel: string; typeKey: string | null; openedOn: IsoDate };

// Income and Expenses first, then the balance sheet; any other root after, by name.
const ROOT_ORDER = ["Income", "Expenses", "Assets", "Liabilities", "Equity"];

function rootRank(name: string): number {
  const rank = ROOT_ORDER.indexOf(name.split(":")[0]);
  return rank === -1 ? ROOT_ORDER.length : rank;
}

/** Every open account but `bankSide` (the one the bank account imports to), grouped by root, Income and Expenses first, by name within each. */
export function inboxCategories(
  accounts: readonly { name: string; openedOn: IsoDate; closedOn: string | null; metadata?: readonly { key: string; value: string }[] | null }[],
  bankSide: string | null = null
): InboxCategory[] {
  const names = accountNames(accounts);
  return accounts
    .filter((account) => account.closedOn === null && account.name !== bankSide)
    .map((account) => ({
      value: account.name,
      label: shownPathUnderRoot(names, account.name),
      rightLabel: account.name.split(":")[0],
      typeKey: account.metadata?.find((entry) => entry.key === ACCOUNT_METADATA_KEYS.type)?.value ?? null,
      openedOn: account.openedOn
    }))
    .sort((first, second) => rootRank(first.value) - rootRank(second.value) || first.label.localeCompare(second.label));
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
  bankSide: BankSide | null = null
): string {
  if (booking.code === "ACCOUNT_NOT_OPEN") {
    const category = categories.find((each) => each.value === account);
    const late = category && category.openedOn > date ? { label: category.label, openedOn: category.openedOn } : bankSide && bankSide.openedOn > date ? { label: bankSide.label, openedOn: bankSide.openedOn } : null;
    if (late) return `${late.label} opens on ${formatShortDate(late.openedOn)}, after this transaction (${formatShortDate(date)}).`;
  }
  return booking.message ?? booking.code ?? "Not posted.";
}
