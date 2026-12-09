import type { AccountTypeKey } from "@/lib/accounts/account-type-keys";
import { ACCOUNT_METADATA_KEYS } from "@/lib/accounts/metadata-keys";

/** Each account's `ui-type`, by account name; accounts without one aren't in it. */
export type AccountTypes = ReadonlyMap<string, string>;

/** The types in gl-node's `accounts`. */
export function accountTypes(accounts: readonly { name: string; metadata: readonly { key: string; value: string }[] }[]): AccountTypes {
  return new Map(
    accounts.flatMap((account) => {
      const type = account.metadata.find((entry) => entry.key === ACCOUNT_METADATA_KEYS.type)?.value;
      return type ? [[account.name, type] as const] : [];
    })
  );
}

/**
 * The type an account goes by (docs/parity/report-sections.md): its own,
 * or its nearest parent's. One that isn't among `fitting`, the types of
 * the account's root, counts as none. Null with no such type.
 */
export function typeOfAccount<Type extends AccountTypeKey>(account: string, types: AccountTypes, fitting: readonly Type[]): Type | null {
  const own = fitting.find((type) => type === types.get(account));
  if (own) return own;
  const parentEnd = account.lastIndexOf(":");
  return parentEnd === -1 ? null : typeOfAccount(account.slice(0, parentEnd), types, fitting);
}
