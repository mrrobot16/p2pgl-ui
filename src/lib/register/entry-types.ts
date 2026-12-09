import { accountDetails, type Metadata } from "@/lib/accounts/account-details";
import { ENTRY_METADATA_KEYS, JOURNAL_ENTRY_TYPE } from "@/lib/transactions/entry-metadata";

/** The types entered in a register's own row, kept in the entry's `ui-type` (docs/parity/register.md, *Entering transactions*). */
export type RegisterEntryType = "check" | "deposit" | "expense" | "transfer" | "cc-credit";

const LABELS: Record<string, string> = { check: "Check", deposit: "Deposit", expense: "Expense", transfer: "Transfer", "cc-credit": "CC credit", [JOURNAL_ENTRY_TYPE]: "Journal entry" };

export function entryTypeLabel(type: RegisterEntryType): string {
  return LABELS[type];
}

/** The button's words: *Add check*, *Add CC credit*. */
export function addLabel(type: RegisterEntryType): string {
  const label = LABELS[type];
  return `Add ${type === "cc-credit" ? label : label.toLowerCase()}`;
}

/** An entry's *Type* in the register, from its `ui-type`; "" without one (the bank feed's, older entries). */
export function shownEntryType(metadata: readonly Metadata[] | null | undefined): string {
  return LABELS[metadata?.find((entry) => entry.key === ENTRY_METADATA_KEYS.type)?.value ?? ""] ?? "";
}

/**
 * What a register's button offers, the first to start with: a bank
 * account's types, a credit card's, an expense or a transfer for an other
 * current asset (as QuickBooks' Expense may be paid from one), or a
 * transfer for any other account. An asset with no type recorded (made
 * outside the app) is offered a bank's, as its columns are a bank's.
 */
export function registerEntryTypes(account: { name: string; metadata?: readonly Metadata[] | null }): readonly RegisterEntryType[] {
  const type = accountDetails(account.metadata).type;
  if (type === "bank" || (!type && account.name.startsWith("Assets:"))) return ["check", "deposit", "expense", "transfer"];
  if (type === "credit-card") return ["expense", "cc-credit", "transfer"];
  if (type === "other-current-asset") return ["expense", "transfer"];
  return ["transfer"];
}

/** What the quick-add button offers for an account, its own first: an expense where the register takes one, else a transfer. */
export function quickAddTypes(account: { name: string; metadata?: readonly Metadata[] | null }): readonly [RegisterEntryType, ...RegisterEntryType[]] {
  const taken = registerEntryTypes(account);
  if (!taken.includes("expense")) return ["transfer"];
  const menu: readonly RegisterEntryType[] = ["deposit", "check", "cc-credit", "transfer"];
  return ["expense", ...menu.filter((type) => taken.includes(type))];
}
