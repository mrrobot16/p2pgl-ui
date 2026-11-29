import type { BankingQuery } from "@/graphql/generated/ledger";
import { negateAmounts, type Amounts } from "@/lib/money/amounts";

export type ConnectedBank = BankingQuery["connectedBanks"][number];
export type BankAccount = ConnectedBank["accounts"][number];

/** What the screen calls a bank Plaid didn't name. */
const UNNAMED_BANK = "Your bank";

export function bankName(bank: Pick<ConnectedBank, "institutionName">): string {
  return bank.institutionName?.trim() || UNNAMED_BANK;
}

/** A bank account as Plaid shows it: its name, then `••1234`. */
export function bankAccountLabel(account: Pick<BankAccount, "name" | "mask">): string {
  return account.mask ? `${account.name} ••${account.mask}` : account.name;
}

/** Plaid's subtype (or type) as the panel shows it: `Checking`, `Credit card`. */
export function bankAccountKind(account: Pick<BankAccount, "type" | "subtype">): string {
  const words = (account.subtype ?? account.type).replaceAll("_", " ").trim();
  // A short one is an abbreviation: CD, IRA, HSA.
  if (/^[a-z0-9]{1,3}$/i.test(words)) return words.toUpperCase();
  return words === "" ? "" : `${words[0].toUpperCase()}${words.slice(1)}`;
}

/** Plaid's codes that mean the bank needs its owner to log in again through Link. */
const LOGIN_NOTICES = new Set(["PENDING_EXPIRATION", "PENDING_DISCONNECT", "USER_PERMISSION_REVOKED", "USER_ACCOUNT_REVOKED"]);

/** Whether the bank needs logging in again: its last sync was refused for a login, or Plaid sent a consent notice. */
export function needsLogin(bank: Pick<ConnectedBank, "lastErrorCode" | "lastNotice">): boolean {
  return bank.lastErrorCode === "ITEM_LOGIN_REQUIRED" || (bank.lastNotice !== null && LOGIN_NOTICES.has(bank.lastNotice));
}

/** One card of the page's top: a bank account that imports to a ledger account. */
export type BankCard = {
  /** The ledger account it imports to, which the address names when it's selected. */
  ledgerAccount: string;
  itemId: string;
  bankName: string;
  accountId: string;
  accountLabel: string;
  /** Plaid's `credit` type: a card, drawn with the card icon. */
  credit: boolean;
  /** The ledger account's balance today, as the chart shows it (Liabilities positive); empty for none. */
  posted: Amounts;
  /** The currency a zero balance is written in: the ledger account's one currency, when it takes one. */
  zeroCurrency: string | null;
  lastSyncedAt: string | null;
  needsLogin: boolean;
};

/** Each ledger account's balance from the balance sheet's rows, for the cards' Posted figure. */
export function postedBalances(balanceSheet: BankingQuery["balanceSheet"]): Map<string, Amounts> {
  return new Map([
    ...balanceSheet.assets.map((row): [string, Amounts] => [row.account, row.balances]),
    ...balanceSheet.liabilities.map((row): [string, Amounts] => [row.account, negateAmounts(row.balances)])
  ]);
}

/**
 * The cards: every bank account chosen to import, by bank then account
 * name. An account not yet chosen has no card; nothing of it is imported.
 */
export function bankCards(banks: readonly ConnectedBank[], balances: ReadonlyMap<string, Amounts>, accounts: BankingQuery["accounts"] = []): BankCard[] {
  const currencies = new Map(accounts.map((account) => [account.name, account.currencies]));
  return banks
    .flatMap((bank) =>
      bank.accounts
        .filter((account) => account.ledgerAccount !== null)
        .map((account) => ({
          ledgerAccount: account.ledgerAccount as string,
          itemId: bank.itemId,
          bankName: bankName(bank),
          accountId: account.accountId,
          accountLabel: bankAccountLabel(account),
          credit: account.type === "credit",
          posted: balances.get(account.ledgerAccount as string) ?? [],
          zeroCurrency: currencies.get(account.ledgerAccount as string)?.length === 1 ? (currencies.get(account.ledgerAccount as string)?.[0] ?? null) : null,
          lastSyncedAt: bank.lastSyncedAt,
          needsLogin: needsLogin(bank)
        }))
    )
    .sort((first, second) => first.bankName.localeCompare(second.bankName) || first.accountLabel.localeCompare(second.accountLabel));
}

/** The ledger accounts a bank account may import to: the open Assets and Liabilities accounts, by name (until account categories say which are banks and cards). */
export function importTargets(accounts: readonly Pick<BankingQuery["accounts"][number], "name" | "closedOn">[]): string[] {
  return accounts
    .filter((account) => account.closedOn === null && /^(Assets|Liabilities)(:|$)/.test(account.name))
    .map((account) => account.name)
    .sort((first, second) => first.localeCompare(second));
}

/** What the panel holds for one bank account: the ledger account chosen ("" for none) and the first date ("" for gl-node's default). */
export type MappingDraft = { ledgerAccount: string; importFrom: string };

export function draftsOf(bank: ConnectedBank): Record<string, MappingDraft> {
  return Object.fromEntries(bank.accounts.map((account) => [account.accountId, { ledgerAccount: account.ledgerAccount ?? "", importFrom: account.importFrom ?? "" }]));
}

export type MappingChange = { kind: "map"; accountId: string; ledgerAccount: string; importFrom: string | null } | { kind: "unmap"; accountId: string };

/**
 * What *Save* sends, in the bank's account order: `mapBankAccount` for an
 * account given a ledger account or a new date, `unmapBankAccount` for one
 * that stops importing; nothing for one left as it was.
 */
export function mappingChanges(bank: ConnectedBank, drafts: Readonly<Record<string, MappingDraft>>): MappingChange[] {
  return bank.accounts.flatMap((account): MappingChange[] => {
    const draft = drafts[account.accountId];
    if (!draft) return [];
    const before = { ledgerAccount: account.ledgerAccount ?? "", importFrom: account.importFrom ?? "" };
    if (draft.ledgerAccount === "") return before.ledgerAccount === "" ? [] : [{ kind: "unmap", accountId: account.accountId }];
    if (draft.ledgerAccount === before.ledgerAccount && draft.importFrom === before.importFrom) return [];
    return [{ kind: "map", accountId: account.accountId, ledgerAccount: draft.ledgerAccount, importFrom: draft.importFrom === "" ? null : draft.importFrom }];
  });
}
