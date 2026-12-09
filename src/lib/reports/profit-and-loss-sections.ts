import { addAmounts, negateAmounts, type Amount, type Amounts } from "@/lib/money/amounts";
import { typeOfAccount, type AccountTypes } from "@/lib/accounts/account-type-lookup";

// QuickBooks' sections of the Profit and Loss, which P&L Detail shares
// (docs/parity/report-sections.md).

/** gl-node's two lists of a Profit and Loss. */
export type ProfitAndLossRoot = "Income" | "Expenses";

/** A section is known by the account type it holds. */
export type ProfitAndLossSectionKey = "income" | "cost-of-goods-sold" | "expenses" | "other-income" | "other-expense";

export type ProfitAndLossSectionLayout = {
  key: ProfitAndLossSectionKey;
  label: string;
  root: ProfitAndLossRoot;
  /** Income is stored negative and shown positive. */
  sign: 1 | -1;
  /** Shown with nothing in it too, and where its root's accounts with no type go. */
  always: boolean;
};

/** In the order they're shown. */
export const PROFIT_AND_LOSS_SECTIONS: readonly ProfitAndLossSectionLayout[] = [
  { key: "income", label: "Income", root: "Income", sign: -1, always: true },
  { key: "cost-of-goods-sold", label: "Cost of Goods Sold", root: "Expenses", sign: 1, always: false },
  { key: "expenses", label: "Expenses", root: "Expenses", sign: 1, always: true },
  { key: "other-income", label: "Other Income", root: "Income", sign: -1, always: false },
  { key: "other-expense", label: "Other Expenses", root: "Expenses", sign: 1, always: false }
];

const ROOT_TYPES: Record<ProfitAndLossRoot, readonly ProfitAndLossSectionKey[]> = {
  Income: ["income", "other-income"],
  Expenses: ["expenses", "cost-of-goods-sold", "other-expense"]
};

/** The section of an account in gl-node's `root` list; with no type that fits, *Income* or *Expenses*. */
export function sectionOfAccount(root: ProfitAndLossRoot, account: string, types: AccountTypes): ProfitAndLossSectionKey {
  return typeOfAccount(account, types, ROOT_TYPES[root]) ?? ROOT_TYPES[root][0];
}

/** The rows between the sections, a profit positive. */
export type ProfitAndLossTotals = { grossProfit: Amount[]; netOperatingIncome: Amount[]; netOtherIncome: Amount[] };

/** One column's totals, from each section's total in stored signs (income negative, so every one is minus a sum). */
export function profitAndLossTotals(sectionTotal: (key: ProfitAndLossSectionKey) => Amounts): ProfitAndLossTotals {
  const less = (...keys: ProfitAndLossSectionKey[]) => negateAmounts(addAmounts(...keys.map(sectionTotal)));
  return {
    grossProfit: less("income", "cost-of-goods-sold"),
    netOperatingIncome: less("income", "cost-of-goods-sold", "expenses"),
    netOtherIncome: less("other-income", "other-expense")
  };
}
