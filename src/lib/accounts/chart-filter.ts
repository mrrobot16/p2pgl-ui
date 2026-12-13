import type { AccountTypeKey } from "@/lib/accounts/account-type-keys";
import { CHART_TYPES, onBalanceSheet, type ChartRow } from "@/lib/accounts/chart-rows";

/**
 * The chart's type filter (docs/parity/chart-of-accounts.md, step 29): the
 * groups first, then the types. It goes by the type an account is listed
 * under, so a subaccount with no type is found under its parent's.
 */

const PAYROLL_DETAIL_TYPES: readonly string[] = ["Payroll Expenses", "Payroll Tax Expenses", "Payroll Wage Expenses"];

export const CHART_FILTER_GROUPS = [
  { value: "balance-sheet", label: "Balance sheet accounts" },
  { value: "profit-and-loss", label: "Profit and loss accounts" },
  { value: "current-assets", label: "Current Assets" },
  { value: "current-liabilities", label: "Current Liabilities" },
  { value: "payroll-expenses", label: "Payroll Expenses" },
  { value: "no-type", label: "No type" }
] as const;

type ChartFilterGroup = (typeof CHART_FILTER_GROUPS)[number]["value"];
/** `""` is *All*. */
export type ChartFilter = "" | ChartFilterGroup | AccountTypeKey;

export const CHART_FILTERS: readonly ChartFilter[] = ["", ...CHART_FILTER_GROUPS.map((group) => group.value), ...CHART_TYPES];

function isListedAs(row: ChartRow, types: readonly AccountTypeKey[]): boolean {
  return row.listedType !== null && types.includes(row.listedType);
}

function matches(row: ChartRow, filter: ChartFilter): boolean {
  switch (filter) {
    case "":
      return true;
    case "balance-sheet":
      return onBalanceSheet(row.name);
    case "profit-and-loss":
      return !onBalanceSheet(row.name);
    case "current-assets":
      return isListedAs(row, ["bank", "accounts-receivable", "other-current-asset"]);
    case "current-liabilities":
      return isListedAs(row, ["accounts-payable", "credit-card", "other-current-liability"]);
    case "payroll-expenses":
      return isListedAs(row, ["expenses"]) && row.listedDetailType !== null && PAYROLL_DETAIL_TYPES.includes(row.listedDetailType);
    case "no-type":
      return row.ownType === null;
    default:
      return row.listedType === filter;
  }
}

/**
 * The rows whose account holds `text` in either name, the path shown or
 * the Beancount name (any case), and which the type
 * filter takes, with the rows above them for where they sit; every row for
 * neither. Sums stay those of the whole chart.
 */
export function filterRows(rows: readonly ChartRow[], text: string, filter: ChartFilter = ""): ChartRow[] {
  const wanted = text.trim().toLowerCase();
  if (wanted === "" && filter === "") return [...rows];
  const kept = new Set<ChartRow>();
  // The rows the current one is under, the outermost first.
  const above: ChartRow[] = [];
  for (const row of rows) {
    above.length = row.depth;
    above.push(row);
    if (row.account !== null && (row.name.toLowerCase().includes(wanted) || row.path.toLowerCase().includes(wanted)) && matches(row, filter)) above.forEach((each) => kept.add(each));
  }
  return rows.filter((row) => kept.has(row));
}
