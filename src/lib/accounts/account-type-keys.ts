/**
 * The type keys kept in an account's `ui-type`. gl-node reads the balance
 * sheet ones for its statement of cash flows (docs/api-gaps.md item 22):
 * don't rename a key without telling the gl-node session.
 *
 * A module of its own, apart from the types' labels, descriptions and
 * detail types (`account-types.ts`): most pages only read an account's key.
 */
export const ACCOUNT_TYPE_KEYS = [
  "bank",
  "accounts-receivable",
  "other-current-asset",
  "fixed-asset",
  "other-asset",
  "credit-card",
  "accounts-payable",
  "other-current-liability",
  "long-term-liability",
  "equity",
  "income",
  "other-income",
  "cost-of-goods-sold",
  "expenses",
  "other-expense"
] as const;

export type AccountTypeKey = (typeof ACCOUNT_TYPE_KEYS)[number];

/** The type key a value is, or null for none or one this list doesn't know. */
export function accountTypeKey(value: string | null): AccountTypeKey | null {
  return ACCOUNT_TYPE_KEYS.find((key) => key === value) ?? null;
}

/** The roots whose accounts hold money (an opening balance; Make inactive refused while not zero). */
export const BALANCE_SHEET_ROOTS: readonly string[] = ["Assets", "Liabilities", "Equity"];
