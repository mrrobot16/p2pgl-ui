import { openNewAccount, type LedgerAsk } from "@/lib/accounts/account-changes";
import { shownNameProblem, type AccountNames } from "@/lib/accounts/account-display";
import { accountNameProblem, fullAccountName, mostUsedCurrency } from "@/lib/accounts/account-names";
import type { AccountDetails } from "@/lib/accounts/account-details";
import type { BankAccount } from "@/lib/banking/banks";
import { formatLongDate, isIsoDate, isoDateOf, type IsoDate } from "@/lib/reports/dates";

/**
 * Adding a bank's accounts to the chart of accounts in one go
 * (docs/parity/banks.md, *Adding a bank's accounts to the chart of
 * accounts*): the ledger account each Plaid account becomes, its name, and
 * the day it opens.
 */

/** The root and the chart's own type and detail type for a Plaid account (the maintainer's table, 2026-12-02). */
export type LedgerKind = { root: "Assets" | "Liabilities"; details: AccountDetails };

const DEPOSITORY_DETAILS: Readonly<Record<string, string>> = { checking: "Checking", savings: "Savings", "money market": "Money Market" };

export function ledgerKind(account: Pick<BankAccount, "type" | "subtype">): LedgerKind {
  const kind = (type: AccountDetails["type"], detailType: string) => ({ type, detailType, description: null, cashFlow: null, name: null });
  if (account.type === "credit") return { root: "Liabilities", details: kind("credit-card", "Credit Card") };
  if (account.type === "loan") return { root: "Liabilities", details: kind("long-term-liability", "Notes Payable") };
  if (account.type === "investment" || account.type === "brokerage") return { root: "Assets", details: kind("other-current-asset", "Investments - Other") };
  if (account.type === "depository") return { root: "Assets", details: kind("bank", DEPOSITORY_DETAILS[(account.subtype ?? "").toLowerCase()] ?? "Checking") };
  return { root: "Assets", details: kind("other-current-asset", "Other Current Assets") };
}

/** One account in the list: Plaid's account, whether it's ticked, and the name typed. */
export type ChartRow = { account: BankAccount; ticked: boolean; typed: string };

function isTaken(fullName: string, taken: ReadonlySet<string>): boolean {
  return [...taken].some((name) => name.toLowerCase() === fullName.toLowerCase());
}

/**
 * The list's rows: every account the bank has that isn't matched (in the
 * books or in the panel's choices), ticked, named as Plaid names it; a
 * name already taken, in the chart or earlier in the list, gets the mask.
 */
export function chartRows(accounts: readonly BankAccount[], matched: ReadonlySet<string>, taken: ReadonlySet<string>): ChartRow[] {
  const used = new Set(taken);
  return accounts
    .filter((account) => !matched.has(account.accountId))
    .map((account) => {
      const root = ledgerKind(account).root;
      let typed = account.name;
      if (isTaken(fullAccountName(root, typed), used) && account.mask) typed = `${account.name} ${account.mask}`;
      used.add(fullAccountName(root, typed));
      return { account, ticked: true, typed };
    });
}

/** The full name a row makes: `Assets:Plaid-Checking`, as *New account* makes names. */
export function chartName(row: ChartRow): string {
  return fullAccountName(ledgerKind(row.account).root, row.typed);
}

/**
 * What's wrong with each ticked row's name, by account id (the *New
 * account* form's words); a name two rows share is taken too, as typed or
 * in the books.
 */
export function chartProblems(rows: readonly ChartRow[], taken: ReadonlySet<string>, names: AccountNames): Record<string, string> {
  const problems: Record<string, string> = {};
  const used = new Set(taken);
  const shown = new Map(names);
  for (const row of rows.filter((each) => each.ticked)) {
    const name = chartName(row);
    const problem = shownNameProblem(row.typed, ledgerKind(row.account).root, shown, [...used]) ?? accountNameProblem(row.typed, name, used);
    if (problem) problems[row.account.accountId] = problem;
    else {
      used.add(name);
      shown.set(name, row.typed.trim());
    }
  }
  return problems;
}

/** *Get transactions from* (QuickBooks' choices when connecting a bank). */
export type TransactionsFrom = "this_year" | "last_year" | "today" | "custom";

/** The choices, with their day in the label: *This year (January 1, 2026)*. */
export function transactionsFromChoices(today: Date = new Date()): { value: TransactionsFrom; label: string }[] {
  const year = today.getFullYear();
  return [
    { value: "this_year", label: `This year (${formatLongDate(`${year}-01-01`)})` },
    { value: "last_year", label: `Last year (${formatLongDate(`${year - 1}-01-01`)})` },
    { value: "today", label: "Today" },
    { value: "custom", label: "Custom date" }
  ];
}

/** The day the new accounts open (and their transactions import from); null for a custom date not yet valid. */
export function openingDay(choice: TransactionsFrom, customDate: string, today: Date = new Date()): IsoDate | null {
  if (choice === "this_year") return `${today.getFullYear()}-01-01`;
  if (choice === "last_year") return `${today.getFullYear() - 1}-01-01`;
  if (choice === "today") return isoDateOf(today);
  return isIsoDate(customDate) ? customDate : null;
}

/** The new account's currency: the one Plaid gives with the balance, else the company's most used. */
export function chartCurrency(account: Pick<BankAccount, "currentBalance">, mostUsed: string): string {
  return account.currentBalance?.currency ?? mostUsed;
}

/** The chart's accounts as the list needs them: every name (closed ones too) and the currencies they take. */
export type ChartAccount = { name: string; closedOn: string | null; currencies: readonly string[] };

/** What adding gave: the accounts opened (Plaid's id to the ledger account's name) and, for each refused, its row and gl-node's words. */
export type AddToChartResult = { opened: Record<string, string>; refused: { row: ChartRow; message: string }[] };

/**
 * Opens each ticked row's account on `day`, as *New account* does (its
 * metadata, the name as typed among it, the currency Plaid gives with the balance, else the company's
 * most used), one after another; one refused doesn't stop the rest.
 */
export async function addToChart(rows: readonly ChartRow[], day: IsoDate, accounts: readonly ChartAccount[], ask: LedgerAsk, describe: (error: unknown) => string): Promise<AddToChartResult> {
  const taken = new Set(accounts.map((account) => account.name));
  const fallbackCurrency = mostUsedCurrency(accounts);
  const result: AddToChartResult = { opened: {}, refused: [] };
  for (const row of rows.filter((each) => each.ticked)) {
    const fullName = chartName(row);
    const saved = await openNewAccount(ask, { fullName, asOf: day, currencies: [chartCurrency(row.account, fallbackCurrency)], details: { ...ledgerKind(row.account).details, name: row.typed }, openingBalance: null }, taken, () => crypto.randomUUID(), describe);
    if (saved.ok) {
      result.opened[row.account.accountId] = fullName;
      taken.add(fullName);
    } else {
      result.refused.push({ row, message: saved.message });
    }
  }
  return result;
}
