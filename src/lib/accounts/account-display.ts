import { ACCOUNT_METADATA_KEYS } from "@/lib/accounts/metadata-keys";

/**
 * The names accounts show (docs/parity/chart-of-accounts.md, *Names
 * shown*): the name as typed, kept in `ui-name`; the Beancount name never
 * changes. An account without one (older, or made outside the app), and a
 * heading that is no account, shows its Beancount part with hyphens as
 * spaces.
 */

/** Each account's own name as typed, by its Beancount name; accounts without one aren't in it. */
export type AccountNames = ReadonlyMap<string, string>;

/** For a list that has no accounts' metadata to hand: every name falls back. */
export const NO_NAMES: AccountNames = new Map();

type NamedAccount = { name: string; metadata?: readonly { key: string; value: string }[] | null };

/** The names typed for these accounts (any list gl-node gives with metadata). */
export function accountNames(accounts: readonly NamedAccount[]): AccountNames {
  const names = new Map<string, string>();
  for (const account of accounts) {
    const typed = account.metadata?.find((entry) => entry.key === ACCOUNT_METADATA_KEYS.name)?.value.trim() ?? "";
    if (typed !== "") names.set(account.name, typed);
  }
  return names;
}

/** A Beancount name part as it shows without a name typed: hyphens as spaces. */
export function partShown(part: string): string {
  return part.replaceAll("-", " ");
}

/** The account's own name as it shows (`Petty Cash` for `Assets:Main:Petty-Cash`). */
export function shownName(names: AccountNames, fullName: string): string {
  return names.get(fullName) ?? partShown(fullName.split(":").at(-1) ?? fullName);
}

/** Each part of the path as it shows, the root first. */
function shownParts(names: AccountNames, fullName: string): string[] {
  const parts = fullName.split(":");
  return parts.map((part, index) => (index === 0 ? part : shownName(names, parts.slice(0, index + 1).join(":"))));
}

/** The whole path as it shows: `Assets › Main › Petty Cash`. */
export function shownPath(names: AccountNames, fullName: string): string {
  return shownParts(names, fullName).join(" › ");
}

/** The path under the root, for lists that name the root beside it (`Main › Petty Cash`); the root alone for a root. */
export function shownPathUnderRoot(names: AccountNames, fullName: string): string {
  const parts = shownParts(names, fullName);
  return parts.length > 1 ? parts.slice(1).join(" › ") : parts[0];
}

/** Whether `search` (already trimmed and lower case) is in either name: the path as it shows, or the Beancount name. */
export function nameMatches(names: AccountNames, fullName: string, search: string): boolean {
  if (search === "") return true;
  return shownPath(names, fullName).toLowerCase().includes(search) || fullName.toLowerCase().includes(search);
}

/** The words a picker's search also matches for an account: its Beancount name. */
export function searchWords(fullName: string): string[] {
  return [fullName];
}

/** Which of `accounts` some text names, any case: the Beancount name, or the path as it shows (*Paste Excel*). */
export function accountNamedBy(names: AccountNames, accounts: readonly string[], text: string): string | null {
  const wanted = text.trim().toLowerCase();
  if (wanted === "") return null;
  return accounts.find((name) => name.toLowerCase() === wanted) ?? accounts.find((name) => shownPath(names, name).toLowerCase() === wanted) ?? null;
}

/**
 * What's wrong with a name typed for an account under `parent` (the root
 * for a top-level account), or null. Another account under the same parent
 * with the same name shown, any case, is refused; `own` is the account
 * being renamed, which doesn't count against itself.
 */
export function shownNameProblem(typed: string, parent: string, names: AccountNames, accounts: readonly string[], own: string | null = null): string | null {
  const name = typed.trim();
  if (name === "") return "Enter the account's name.";
  if (name.includes(":")) return "An account's name can't contain a colon.";
  const siblings = accounts.filter((account) => account !== own && account.lastIndexOf(":") === parent.length && account.startsWith(`${parent}:`));
  if (siblings.some((account) => shownName(names, account).toLowerCase() === name.toLowerCase())) {
    return `There's already an account named ${name} under ${parent.includes(":") ? shownName(names, parent) : parent}.`;
  }
  return null;
}
