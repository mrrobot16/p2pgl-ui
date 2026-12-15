import Big from "big.js";

import type { ByPayeeQuery } from "@/graphql/generated/ledger/by-payee";
import { shownPathUnderRoot, type AccountNames } from "@/lib/accounts/account-display";
import { addAmounts, amountsAreZero, negateAmounts, type Amount, type Amounts } from "@/lib/money/amounts";
import type { AccountFigures } from "@/lib/reports/account-tree";

/** What the transactions without a payee are listed under, last in each section. */
export const NO_PAYEE_LABEL = "No payee";

/** An account's figure for one payee, in stored signs, by its path under the root (*Office › Supplies*). */
export type PayeeAccount = { name: string; label: string; figures: Amounts };

/** A payee in a section. `total` is null where gl-node rounded: rounded figures aren't added up. */
export type PayeeRow = { key: string; payee: string | null; label: string; accounts: readonly PayeeAccount[]; total: Amounts | null };

/** *Income* or *Expenses*. Income is stored negative, so it shows with its sign flipped (`sign` -1). */
export type PayeeSection = { key: "Income" | "Expenses"; sign: 1 | -1; emptyNote: string; payees: readonly PayeeRow[]; total: Amounts | null };

export type ByPayeeReport = {
  sections: readonly PayeeSection[];
  /** gl-node's own net income for the period. */
  net: Amounts;
  /** gl-node rounded no figure, so every total shows. */
  exact: boolean;
  /** Nothing in either section. */
  empty: boolean;
};

type GroupedAnswer = ByPayeeQuery["groupedIncomeStatement"];

function sumOf(accounts: readonly { balances: Amounts }[]): Amount[] {
  return addAmounts(...accounts.map((account) => account.balances));
}

/** The currencies of these lists, the one in most of them first (then by name). */
function currenciesByUse(lists: readonly Amounts[]): string[] {
  const uses = new Map<string, number>();
  for (const list of lists) for (const { currency } of list) uses.set(currency, (uses.get(currency) ?? 0) + 1);
  return [...uses].sort(([first, firstUses], [second, secondUses]) => secondUses - firstUses || first.localeCompare(second)).map(([currency]) => currency);
}

/**
 * The larger figure first, as shown: by the first of `currencies`, those
 * without it after those with it, then by the next one.
 */
function compareLargest(first: Amounts, second: Amounts, currencies: readonly string[]): number {
  for (const currency of currencies) {
    const firstAmount = first.find((amount) => amount.currency === currency);
    const secondAmount = second.find((amount) => amount.currency === currency);
    if (firstAmount && secondAmount) {
      const order = new Big(secondAmount.number).cmp(firstAmount.number);
      if (order !== 0) return order;
    } else if (firstAmount) return -1;
    else if (secondAmount) return 1;
  }
  return 0;
}

/** The largest first as the report shows them, then by label. */
function largestFirst<Item extends { label: string }>(items: readonly Item[], figuresOf: (item: Item) => Amounts, sign: 1 | -1): Item[] {
  const shown = items.map((item) => ({ item, figures: sign === -1 ? negateAmounts(figuresOf(item)) : figuresOf(item) }));
  const currencies = currenciesByUse(shown.map(({ figures }) => figures));
  return shown.sort((first, second) => compareLargest(first.figures, second.figures, currencies) || first.item.label.localeCompare(second.item.label)).map(({ item }) => item);
}

function payeeSection(key: "Income" | "Expenses", answer: GroupedAnswer, names: AccountNames): PayeeSection {
  const sign = key === "Income" ? -1 : 1;
  const accountsOf = (statement: { income: AccountFigures[]; expenses: AccountFigures[] }) => (key === "Income" ? statement.income : statement.expenses).filter((account) => !amountsAreZero(account.balances));
  const groups = answer.groups.flatMap((group) => {
    const accounts = accountsOf(group);
    if (accounts.length === 0) return [];
    const row: PayeeRow = {
      key: group.value === null ? `${key}/` : `${key}/${group.value}`,
      payee: group.value,
      label: group.value ?? NO_PAYEE_LABEL,
      accounts: largestFirst(
        accounts.map((account) => ({ name: account.account, label: shownPathUnderRoot(names, account.account), figures: account.balances })),
        (account) => account.figures,
        sign
      ),
      total: group.exact ? sumOf(accounts) : null
    };
    // Put in order by the same sum even where it's too rounded to show.
    return [{ row, label: row.label, sum: sumOf(accounts) }];
  });
  const ordered = largestFirst(groups.filter((group) => group.row.payee !== null), (group) => group.sum, sign);
  return {
    key,
    sign,
    emptyNote: key === "Income" ? "No income this period." : "No expenses this period.",
    payees: [...ordered, ...groups.filter((group) => group.row.payee === null)].map((group) => group.row),
    total: answer.total.exact ? sumOf(key === "Income" ? answer.total.income : answer.total.expenses) : null
  };
}

/**
 * *Income & Expenses by Payee* (docs/parity/by-payee.md): each section's
 * payees, the largest first and *No payee* last, with the accounts under
 * them. Every total is added up from the rows of this one answer, and Net
 * Income is gl-node's own.
 */
export function byPayeeReport(answer: GroupedAnswer, names: AccountNames): ByPayeeReport {
  const sections = [payeeSection("Income", answer, names), payeeSection("Expenses", answer, names)];
  return {
    sections,
    net: answer.total.net,
    exact: answer.total.exact && answer.groups.every((group) => group.exact),
    empty: sections.every((section) => section.payees.length === 0)
  };
}

/** The sections' keys: open when the report opens, with every payee closed. */
export const SECTION_KEYS: readonly string[] = ["Income", "Expenses"];

/** Every section and payee that opens, for *Expand all*. */
export function openableKeys(report: ByPayeeReport): string[] {
  return report.sections.flatMap((section) => [section.key, ...section.payees.map((payee) => payee.key)]);
}

/** A figure clicked: a payee's in a section, or one account's under it (`account`, else null). */
export type PayeeFigure = { payeeKey: string; account: string | null };

/** What's behind a figure: its section, the payee, and the accounts whose entries make it up; null when the report no longer has it. */
export function findPayeeFigure(report: ByPayeeReport, { payeeKey, account }: PayeeFigure): { section: PayeeSection; payee: PayeeRow; accounts: readonly PayeeAccount[]; total: Amounts | null } | null {
  for (const section of report.sections) {
    const payee = section.payees.find((row) => row.key === payeeKey);
    if (!payee) continue;
    if (account === null) return { section, payee, accounts: payee.accounts, total: payee.total };
    const found = payee.accounts.find((row) => row.name === account);
    return found ? { section, payee, accounts: [found], total: found.figures } : null;
  }
  return null;
}
