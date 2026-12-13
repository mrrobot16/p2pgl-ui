import type { HomeQuery, HomeWithWaitingQuery } from "@/graphql/generated/ledger/home";
import { accountNames } from "@/lib/accounts/account-display";
import { bankCards, cardKey, postedBalances, waitingCounts } from "@/lib/banking/banks";
import type { Amount, Amounts } from "@/lib/money/amounts";
import { registerEntryTypes, type RegisterEntryType } from "@/lib/register/entry-types";
import { isBankingAccount, registerAccounts } from "@/lib/register/register";
import { accountTitle } from "@/lib/transactions/transaction-rows";

/** Home's answer, with the inbox's counts for a key that can see them. */
export type HomeAnswer = HomeQuery & Partial<Pick<HomeWithWaitingQuery, "bankInbox">>;

/** One account of Home's *Bank accounts* card. */
export type HomeBankAccount = {
  name: string;
  label: string;
  /** Its balance in the books today, a liability's turned positive; empty for none. */
  posted: Amounts;
  /** The currency a zero is written in, when the account takes one. */
  zeroCurrency: string | null;
  /** Null when no bank imports to it. */
  bank: {
    /** Each bank account's own balance (more than one can import to an account); empty until Plaid sends one. */
    balances: readonly Amount[];
    /** When the oldest of them was read. */
    updatedAt: string | null;
    needsLogin: boolean;
    /** Null for a key that can't see the inbox. */
    waiting: number | null;
  } | null;
};

/** The open accounts Home counts as banking: type Bank or Credit Card, or a connected bank imports to it. By name. */
function bankingAccounts({ accounts, connectedBanks }: Pick<HomeQuery, "accounts" | "connectedBanks">): HomeQuery["accounts"] {
  const imported = new Set((connectedBanks ?? []).flatMap((bank) => bank.accounts.map((account) => account.ledgerAccount)));
  return registerAccounts(accounts).filter((account) => isBankingAccount(account) || imported.has(account.name));
}

export function homeBankAccounts(answer: HomeAnswer): HomeBankAccount[] {
  const posted = answer.balanceSheet ? postedBalances(answer.balanceSheet) : new Map<string, Amounts>();
  const cards = bankCards(answer.connectedBanks ?? [], posted, answer.accounts);
  const counts = answer.bankInbox ? waitingCounts(answer.bankInbox.waitingByAccount) : null;
  const names = accountNames(answer.accounts);
  return bankingAccounts(answer).map((account) => {
    const own = cards.filter((card) => card.ledgerAccount === account.name);
    const times = own.map((card) => card.balanceReadAt ?? card.lastSyncedAt).filter((time) => time !== null);
    return {
      name: account.name,
      label: accountTitle(account.name, names),
      posted: posted.get(account.name) ?? [],
      zeroCurrency: account.currencies.length === 1 ? account.currencies[0] : null,
      bank:
        own.length === 0
          ? null
          : {
              balances: own.flatMap((card) => (card.bankBalance === null ? [] : [card.bankBalance])),
              updatedAt: times.sort()[0] ?? null,
              needsLogin: own.some((card) => card.needsLogin),
              waiting: counts === null ? null : own.reduce((sum, card) => sum + (counts.get(cardKey(card)) ?? 0), 0)
            }
    };
  });
}

/** The banking accounts whose register takes a type of entry: a credit card takes an expense, but no check or deposit. */
export function accountsTaking(type: RegisterEntryType, answer: Pick<HomeQuery, "accounts" | "connectedBanks">): string[] {
  return bankingAccounts(answer)
    .filter((account) => registerEntryTypes(account).includes(type))
    .map((account) => account.name);
}

/** `Updated 5 minutes ago`; null without a time. */
export function updatedText(time: string | null, now: Date = new Date()): string | null {
  const moment = time === null ? Number.NaN : new Date(time).getTime();
  if (Number.isNaN(moment)) return null;
  const minutes = Math.floor((now.getTime() - moment) / 60_000);
  if (minutes < 1) return "Updated just now";
  const [count, unit] = minutes < 60 ? [minutes, "minute"] : minutes < 1440 ? [Math.floor(minutes / 60), "hour"] : [Math.floor(minutes / 1440), "day"];
  return `Updated ${count} ${unit}${count === 1 ? "" : "s"} ago`;
}
