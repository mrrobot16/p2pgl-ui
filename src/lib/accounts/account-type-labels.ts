import type { AccountTypeKey } from "@/lib/accounts/account-type-keys";

/**
 * What each account type is called, apart from the descriptions and detail
 * types (`account-types.ts`): the chart shows the names only.
 */
export const ACCOUNT_TYPE_LABELS: Readonly<Record<AccountTypeKey, string>> = {
  bank: "Bank",
  "accounts-receivable": "Accounts receivable (A/R)",
  "other-current-asset": "Other Current Assets",
  "fixed-asset": "Fixed Assets",
  "other-asset": "Other Assets",
  "credit-card": "Credit Card",
  "accounts-payable": "Accounts payable (A/P)",
  "other-current-liability": "Other Current Liabilities",
  "long-term-liability": "Long Term Liabilities",
  equity: "Equity",
  income: "Income",
  "other-income": "Other Income",
  "cost-of-goods-sold": "Cost of Goods Sold",
  expenses: "Expenses",
  "other-expense": "Other Expense"
};
