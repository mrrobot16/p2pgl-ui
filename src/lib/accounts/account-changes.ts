import Big from "big.js";

import { OpenAccountDocument } from "@/graphql/generated/ledger/accounts";
import { AppendJournalEntryDocument } from "@/graphql/generated/ledger/journal-entry";
import { ACCOUNT_METADATA_KEYS, newAccountMetadata, type AccountDetails } from "@/lib/accounts/account-details";
import { shownName, type AccountNames, NO_NAMES } from "@/lib/accounts/account-display";
import { BALANCE_SHEET_ROOTS } from "@/lib/accounts/account-type-keys";
import { amountsAreZero, negateAmounts, type Amount, type Amounts } from "@/lib/money/amounts";
import { formatAmount } from "@/lib/money/format-amount";
import type { IsoDate } from "@/lib/reports/dates";

/** Where an opening balance's other side goes, as QuickBooks' *Opening Balance Equity*. */
export const OPENING_BALANCE_EQUITY = "Equity:Opening-Balances";

/**
 * The day an Income, Other Income, Cost of Goods Sold, Expenses or Other
 * Expense account opens: early enough for any entry, however old (a bank
 * transaction of September can use an account made in December). QuickBooks
 * asks *As of* only with a balance sheet account's opening balance
 * (docs/parity/chart-of-accounts.md, the maintainer, 2026-12-02).
 */
export const PROFIT_AND_LOSS_OPENS_ON: IsoDate = "1970-01-01";

/** The day a new account under `root` opens: *As of* for a balance sheet account, else January 1, 1970. */
export function openingDay(root: string, asOf: IsoDate): IsoDate {
  return BALANCE_SHEET_ROOTS.includes(root) ? asOf : PROFIT_AND_LOSS_OPENS_ON;
}

/** Sends one operation to the open company's ledger; throws gl-node's refusal. */
export type LedgerAsk = (operation: string, variables: Record<string, unknown>) => Promise<unknown>;

export type NewAccount = {
  fullName: string;
  /** The day it opens, and its opening balance's date. */
  asOf: IsoDate;
  /** Empty: any currency. */
  currencies: readonly string[];
  details: AccountDetails;
  /** As shown: positive for money in an asset, owed on a liability, or put into equity. */
  openingBalance: Amount | null;
};

export type SaveResult = { ok: true } | { ok: false; message: string; opened: boolean };


/**
 * Opens a new account with its metadata on its *As of* day; with an
 * opening balance, opens `Equity:Opening-Balances` too when the books have
 * none, then writes the entry *Opening balance* on that day: the amount to
 * the account (a debit for an asset, a credit for a liability or equity),
 * the other side to Opening Balance Equity (docs/parity/chart-of-accounts.md,
 * step 14).
 */
export async function openNewAccount(
  ask: LedgerAsk,
  account: NewAccount,
  existingNames: ReadonlySet<string>,
  newIdentifier: () => string,
  describe: (error: unknown) => string
): Promise<SaveResult> {
  try {
    await ask(OpenAccountDocument.toString(), {
      name: account.fullName,
      date: account.asOf,
      currencies: account.currencies.length > 0 ? account.currencies : null,
      metadata: newAccountMetadata(newIdentifier(), account.details)
    });
  } catch (error) {
    return { ok: false, opened: false, message: describe(error) };
  }

  const balance = account.openingBalance;
  if (balance === null || new Big(balance.number).eq(0)) return { ok: true };
  try {
    if (!existingNames.has(OPENING_BALANCE_EQUITY)) {
      await ask(OpenAccountDocument.toString(), {
        name: OPENING_BALANCE_EQUITY,
        date: account.asOf,
        currencies: null,
        metadata: [
          { key: ACCOUNT_METADATA_KEYS.id, value: newIdentifier() },
          { key: ACCOUNT_METADATA_KEYS.type, value: "equity" },
          { key: ACCOUNT_METADATA_KEYS.detailType, value: "Opening Balance Equity" }
        ]
      });
    }
    // Liabilities and equity are stored negative: what's owed is a credit.
    const stored = account.fullName.startsWith("Assets:") ? balance : negateAmounts([balance])[0];
    await ask(AppendJournalEntryDocument.toString(), {
      input: {
        date: account.asOf,
        narration: "Opening balance",
        postings: [
          { account: account.fullName, amount: stored },
          { account: OPENING_BALANCE_EQUITY, amount: negateAmounts([stored])[0] }
        ]
      }
    });
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      opened: true,
      message: `${account.details.name?.trim() || shownName(NO_NAMES, account.fullName)} was opened, but its opening balance wasn't booked: ${describe(error)} Enter it as a journal entry.`
    };
  }
}

/**
 * Why *Make inactive* can't close an account now, or null: a balance sheet
 * account holding money today (shown as the chart shows it), or one with
 * open subaccounts (docs/parity/chart-of-accounts.md, step 14).
 */
export function inactiveRefusal(fullName: string, balance: Amounts, openNames: readonly string[], names: AccountNames): string | null {
  const root = fullName.split(":")[0];
  if (BALANCE_SHEET_ROOTS.includes(root) && !amountsAreZero(balance)) {
    const shown = root === "Assets" ? balance : negateAmounts(balance);
    const held = shown.filter((amount) => !new Big(amount.number).eq(0)).map(formatAmount).join(" and ");
    return `${shownName(names, fullName)} still holds ${held}. Move it to another account first.`;
  }
  if (openNames.some((name) => name.startsWith(`${fullName}:`))) return "Make its subaccounts inactive first.";
  return null;
}
