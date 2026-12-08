import { accountType, type AccountTypeKey } from "@/lib/accounts/account-types";
import { cashFlowSection, type CashFlowSection } from "@/lib/accounts/cash-flow-sections";
import { ACCOUNT_METADATA_KEYS } from "@/lib/accounts/metadata-keys";

export { ACCOUNT_METADATA_KEYS };

export type Metadata = { key: string; value: string };

/** What the app keeps of an account beside its name. `cashFlow`: its section on the Statement of Cash Flows; null is *Automatic*. */
export type AccountDetails = { type: AccountTypeKey | null; detailType: string | null; description: string | null; cashFlow: CashFlowSection | null };

export const NO_DETAILS: AccountDetails = { type: null, detailType: null, description: null, cashFlow: null };

/** An account's details from its metadata; a type this list doesn't know reads as none. */
export function accountDetails(metadata: readonly Metadata[] | null | undefined): AccountDetails {
  const valueOf = (key: string) => metadata?.find((entry) => entry.key === key)?.value ?? null;
  return {
    type: accountType(valueOf(ACCOUNT_METADATA_KEYS.type))?.key ?? null,
    detailType: valueOf(ACCOUNT_METADATA_KEYS.detailType),
    description: valueOf(ACCOUNT_METADATA_KEYS.description),
    cashFlow: cashFlowSection(valueOf(ACCOUNT_METADATA_KEYS.cashFlow))
  };
}

/** A new account's metadata: its UUID, type, detail type, and its cash flow section and description when there is one. */
export function newAccountMetadata(identifier: string, details: AccountDetails): Metadata[] {
  const entries: Metadata[] = [{ key: ACCOUNT_METADATA_KEYS.id, value: identifier }];
  if (details.type) entries.push({ key: ACCOUNT_METADATA_KEYS.type, value: details.type });
  if (details.detailType) entries.push({ key: ACCOUNT_METADATA_KEYS.detailType, value: details.detailType });
  if (details.cashFlow) entries.push({ key: ACCOUNT_METADATA_KEYS.cashFlow, value: details.cashFlow });
  const description = details.description?.trim() ?? "";
  if (description !== "") entries.push({ key: ACCOUNT_METADATA_KEYS.description, value: description });
  return entries;
}

/** What `updateAccount` is given: the keys that changed, an emptied one as an empty value (which clears it). */
export function detailChanges(before: AccountDetails, after: AccountDetails): Metadata[] {
  const changes: Metadata[] = [];
  const compare = (key: string, was: string | null, now: string | null) => {
    const cleaned = now?.trim() ?? "";
    if ((was ?? "") !== cleaned) changes.push({ key, value: cleaned });
  };
  compare(ACCOUNT_METADATA_KEYS.type, before.type, after.type);
  compare(ACCOUNT_METADATA_KEYS.detailType, before.detailType, after.detailType);
  compare(ACCOUNT_METADATA_KEYS.cashFlow, before.cashFlow, after.cashFlow);
  compare(ACCOUNT_METADATA_KEYS.description, before.description, after.description);
  return changes;
}
