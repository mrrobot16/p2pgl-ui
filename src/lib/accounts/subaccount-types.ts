import { accountDetails, type AccountDetails, type Metadata } from "@/lib/accounts/account-details";
import type { AccountTypeKey } from "@/lib/accounts/account-type-keys";
import { accountType, typesUnder } from "@/lib/accounts/account-types";
import { accountTypes, typeOfAccount } from "@/lib/accounts/account-type-lookup";

/**
 * QuickBooks' rule: a subaccount has its parent's type; its detail type may
 * differ (docs/parity/chart-of-accounts.md, step 29).
 */

type TypedAccount = { name: string; closedOn: string | null; metadata?: readonly Metadata[] | null };

/** The type when it's one of the account's root; a type of another root counts as none. */
function fittingType(name: string, key: AccountTypeKey | null): AccountTypeKey | null {
  const type = accountType(key);
  return type && name.startsWith(`${type.root}:`) ? type.key : null;
}

/** An account's own type; null for none, or one of another root. */
export function ownTypeOf(account: TypedAccount): AccountTypeKey | null {
  return fittingType(account.name, accountDetails(account.metadata).type);
}

/** The type each account goes by: its own, or its nearest parent's; null for none. Names that are no account have their parents'. */
function typeLookup(accounts: readonly TypedAccount[]): (name: string) => AccountTypeKey | null {
  const types = accountTypes(accounts.map((account) => ({ name: account.name, metadata: account.metadata ?? [] })));
  return (name) => {
    const fitting = typesUnder(name.split(":")[0]).map((type) => type.key);
    return typeOfAccount(name, types, fitting);
  };
}

/** The type an account goes by: its own, or its nearest parent's. */
export function listedTypeOf(name: string, accounts: readonly TypedAccount[]): AccountTypeKey | null {
  return typeLookup(accounts)(name);
}

/** The type a subaccount's parent goes by; null under a parent with none, or for an account that isn't a subaccount. */
export function parentTypeOf(name: string, accounts: readonly TypedAccount[]): AccountTypeKey | null {
  return listedTypeOf(name.slice(0, name.lastIndexOf(":")), accounts);
}

/** The parents a new account of this type may have: the open accounts of the same type, and those with no type. */
export function parentsFor(type: AccountTypeKey, accounts: readonly TypedAccount[]): string[] {
  const root = accountType(type)?.root;
  const listedType = typeLookup(accounts);
  return accounts
    .filter((account) => account.closedOn === null && account.name.startsWith(`${root}:`))
    .filter((account) => [type, null].includes(listedType(account.name)))
    .map((account) => account.name);
}

/** The subaccounts a parent's new type changes: every one under it with another type of its own, inactive ones too. One with none follows its parent. */
export function subaccountsToChange<Account extends { name: string; details: AccountDetails }>(parent: string, type: AccountTypeKey, accounts: readonly Account[]): Account[] {
  return accounts.filter((account) => {
    const own = account.name.startsWith(`${parent}:`) ? fittingType(account.name, account.details.type) : null;
    return own !== null && own !== type;
  });
}

/** The question before a parent's new type changes its subaccounts. */
export function changeSubaccountsQuestion(count: number, type: AccountTypeKey, parent: string): { title: string; message: string; confirmLabel: string } {
  const one = count === 1;
  return {
    title: `Change ${count} ${one ? "subaccount" : "subaccounts"} too?`,
    message: `${one ? "It'll" : "They'll"} be ${accountType(type)?.label}, like ${parent}.`,
    confirmLabel: one ? "Change it" : "Change them"
  };
}

/** What the panel says when a save stopped partway: how far it got, and why. */
export function partwayMessage(parent: string, changed: number, count: number, reason: string): string {
  const progress = changed === count ? `${count === 1 ? "The subaccount was" : "The subaccounts were"} changed, but ${parent} wasn't.` : `${changed} of ${count} subaccounts changed, and ${parent} wasn't.`;
  return `${progress} ${reason} Save again to finish.`;
}
