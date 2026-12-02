import { accountDetails, type Metadata } from "@/lib/accounts/account-details";
import { BALANCE_SHEET_ROOTS } from "@/lib/accounts/account-types";
import { negateAmounts, type Amount, type Amounts } from "@/lib/money/amounts";
import { TRANSACTION_PERIODS, type PeriodChoices } from "@/lib/reports/report-period";
import { accountTitle } from "@/lib/transactions/transaction-rows";

/** A register's page: 100 rows, newest first (docs/parity/register.md). */
export const REGISTER_PAGE_SIZE = 100;

/** The register's dates: the Transactions list's choices, everything by default. */
export const REGISTER_PERIOD_CHOICES: PeriodChoices = { options: TRANSACTION_PERIODS, defaultPeriod: "all_dates" };

type RegisterAccount = { name: string; closedOn: string | null; metadata?: readonly Metadata[] | null };

/** The accounts with a register: open, on the balance sheet (income and expenses get a report instead). */
export function registerAccounts<Account extends RegisterAccount>(accounts: readonly Account[]): Account[] {
  return accounts.filter((account) => account.closedOn === null && BALANCE_SHEET_ROOTS.includes(account.name.split(":")[0])).sort((first, second) => first.name.localeCompare(second.name));
}

/** The register's title by the account's type, as the old app; by its root without one. */
export function registerTitle(account: RegisterAccount): string {
  const type = accountDetails(account.metadata).type;
  if (type === "bank") return "Bank Register";
  if (type === "credit-card") return "Credit Card Register";
  const root = account.name.split(":")[0];
  if (root === "Liabilities") return "Liability Register";
  if (root === "Equity") return "Equity Register";
  return "Asset Register";
}

/** Whether the page offers *< Back To Banking*: a bank or credit card account. */
export function isBankingAccount(account: RegisterAccount): boolean {
  const type = accountDetails(account.metadata).type;
  return type === "bank" || type === "credit-card";
}

/**
 * The two amount columns, as QuickBooks names them for the account: money
 * out and in for an asset; owed more and less on a credit card; more and
 * less for other liabilities and equity. The first takes a line stored
 * negative, the second one stored positive; both show positive.
 */
export function amountColumns(account: RegisterAccount): readonly [string, string] {
  const root = account.name.split(":")[0];
  if (root === "Assets") return ["Payment", "Deposit"];
  if (accountDetails(account.metadata).type === "credit-card") return ["Charge", "Payment"];
  return ["Increase", "Decrease"];
}

/** Which amount column a line goes in (0 or 1), and the figure shown there. */
export function amountCell(amount: Amount): { column: 0 | 1; shown: Amount } {
  const negative = amount.number.trim().startsWith("-");
  return { column: negative ? 0 : 1, shown: negative ? negateAmounts([amount])[0] : amount };
}

/** A balance as the register shows it: Liabilities and Equity positive, as on the reports. */
export function shownBalance(accountName: string, balance: Amounts): Amount[] {
  return accountName.startsWith("Assets:") ? [...balance] : negateAmounts(balance);
}

/** The *Account* cell: the entry's other account, or *-Split-* when it has several (QuickBooks). */
export function otherAccountCell(otherAccounts: readonly string[]): string {
  if (otherAccounts.length === 0) return "";
  return otherAccounts.length === 1 ? accountTitle(otherAccounts[0]) : "-Split-";
}

const COUNT = new Intl.NumberFormat("en-US");

/** The register's pager for a page (counted from 0) of `total` lines: the old app's words. */
export type RegisterPager = { pageIndex: number; pageCount: number; offset: number; range: string };

/**
 * The page asked for, kept within the lines gl-node counts
 * (`registerPage`'s `total`, gl-node 0.7.0), and its range as the old
 * app's pager writes it: `201-300 of 1,156`.
 */
export function registerPager(total: number, pageIndex: number): RegisterPager {
  const pageCount = Math.max(1, Math.ceil(total / REGISTER_PAGE_SIZE));
  const index = Math.min(Math.max(0, pageIndex), pageCount - 1);
  const offset = index * REGISTER_PAGE_SIZE;
  const range = total === 0 ? "0" : `${COUNT.format(offset + 1)}-${COUNT.format(Math.min(offset + REGISTER_PAGE_SIZE, total))} of ${COUNT.format(total)}`;
  return { pageIndex: index, pageCount, offset, range };
}
