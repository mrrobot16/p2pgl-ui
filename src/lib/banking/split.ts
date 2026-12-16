import Big from "big.js";

import type { SplitLineInput } from "@/graphql/generated/ledger/split-bank-transaction";
import { NO_NAMES, shownPathUnderRoot } from "@/lib/accounts/account-display";
import type { InboxCategory } from "@/lib/banking/inbox-categories";
import { lateAccounts, type BankSide, type LateAccount } from "@/lib/banking/open-earlier";
import type { Amount } from "@/lib/money/amounts";
import { PROJECT_KEY, takesProject } from "@/lib/projects/projects";
import type { IsoDate } from "@/lib/reports/dates";
import { ENTRY_METADATA_KEYS } from "@/lib/transactions/entry-metadata";

/**
 * Splitting a bank transaction over several accounts (docs/parity/bank-transactions.md,
 * *Split*; gl-node 0.9.0). Amounts are typed positive for the bank's
 * direction, whichever it is; a minus goes the other way (a $97 payout:
 * $100 of sales, -$3 of fees). Only the split window imports this.
 */

/** A line as typed; its project's id, "" for none (docs/parity/projects.md, part 4). */
export type SplitLine = { key: string; account: string; description: string; amount: string; project: string };

export const FEWEST_SPLIT_LINES = 2;
/** gl-node's most lines in a split. */
export const MOST_SPLIT_LINES = 100;

let lineCount = 0;

function newLine(typed: Partial<Omit<SplitLine, "key">> = {}): SplitLine {
  lineCount += 1;
  return { key: `split-line-${lineCount}`, account: "", description: "", amount: "", project: "", ...typed };
}

/** The lines the window starts with, and *Reset* goes back to: two, the first with the row's category and its project. */
export function startingSplitLines(account: string, project = ""): SplitLine[] {
  return [newLine({ account, project }), newLine()];
}

/** A line given another category: its project stays only on an income or expense account, as a journal entry's line. */
export function lineWithAccount(line: SplitLine, account: string): SplitLine {
  return { ...line, account, project: account === "" || takesProject(account) ? line.project : "" };
}

/** A typed amount, or null when there's none or it isn't a number (`1,250.50`, `-3`, `-$3`; a `$` or `,` is let through). */
export function splitAmount(text: string): Big | null {
  const cleaned = text.replace(/[$,\s]/g, "");
  return /^-?(\d+\.?\d*|\.\d+)$/.test(cleaned) ? new Big(cleaned) : null;
}

function decimalsOf(text: string): number {
  return (text.split(".")[1] ?? "").replace(/\D/g, "").length;
}

/** *Split amount* and *Difference* (what's left of the bank's amount): the typed amounts that are numbers, added up. */
export function splitTotals(lines: readonly SplitLine[], bankAmount: Amount): { split: string; original: string; difference: string } {
  const original = new Big(bankAmount.number).abs();
  const split = lines.reduce((sum, line) => sum.plus(splitAmount(line.amount) ?? 0), new Big(0));
  return { split: split.toFixed(), original: original.toFixed(), difference: original.minus(split).toFixed() };
}

/** What's left, as an amount field holds it (`40.00`); "" when nothing is, or the amount to split isn't known yet (the register's, until typed). */
function amountLeft(lines: readonly SplitLine[], bankAmount: Amount): string {
  if (new Big(bankAmount.number).eq(0)) return "";
  const { difference } = splitTotals(lines, bankAmount);
  return new Big(difference).eq(0) ? "" : new Big(difference).toFixed(Math.max(2, decimalsOf(difference)));
}

/** *Add lines*: one more, starting at what's left; none past gl-node's most. */
export function withAddedLine(lines: readonly SplitLine[], bankAmount: Amount): SplitLine[] {
  return lines.length >= MOST_SPLIT_LINES ? [...lines] : [...lines, newLine({ amount: amountLeft(lines, bankAmount) })];
}

/** Leaving a line's amount: the last line, when it has none yet, takes what's left. */
export function withLastLineFilled(lines: readonly SplitLine[], leftKey: string, bankAmount: Amount): SplitLine[] {
  const last = lines[lines.length - 1];
  const left = lines.find((line) => line.key === leftKey);
  if (!left || left === last || last.amount.trim() !== "" || splitAmount(left.amount) === null) return [...lines];
  return [...lines.slice(0, -1), { ...last, amount: amountLeft(lines, bankAmount) }];
}

/** Whether it can be posted: every line with a category and an amount, and nothing left over. */
export function splitReady(lines: readonly SplitLine[], bankAmount: Amount): boolean {
  if (lines.length < FEWEST_SPLIT_LINES || lines.length > MOST_SPLIT_LINES) return false;
  const complete = lines.every((line) => line.account !== "" && !(splitAmount(line.amount) ?? new Big(0)).eq(0));
  return complete && new Big(splitTotals(lines, bankAmount).difference).eq(0);
}

/** Whether closing would lose something: an amount, a description, or a category or project other than the one it started with. */
export function splitTyped(lines: readonly SplitLine[], startingAccount: string, startingProject = ""): boolean {
  return lines.some((line, index) => line.amount.trim() !== "" || line.description.trim() !== "" || line.account !== (index === 0 ? startingAccount : "") || line.project !== (index === 0 ? startingProject : ""));
}

/**
 * The lines as gl-node takes them: in the bank's sign (money out negative),
 * each with at least the bank amount's decimals, its description as
 * `ui-memo` (gl-node takes no control character in one), and its project
 * when its account takes one.
 */
export function splitLinesInput(lines: readonly SplitLine[], bankAmount: Amount): SplitLineInput[] {
  const moneyOut = new Big(bankAmount.number).lt(0);
  return lines.map((line) => {
    const typed = splitAmount(line.amount) ?? new Big(0);
    const description = line.description.replace(/\p{Cc}+/gu, " ").trim();
    return {
      account: line.account,
      amount: (moneyOut ? typed.times(-1) : typed).toFixed(Math.max(decimalsOf(line.amount), decimalsOf(bankAmount.number))),
      metadata: [...(description === "" ? [] : [{ key: ENTRY_METADATA_KEYS.lineMemo, value: description }]), ...(line.project !== "" && takesProject(line.account) ? [{ key: PROJECT_KEY, value: line.project }] : [])]
    };
  });
}

/** Every account the split needs that opens after the transaction, each once: the lines', then the bank side. */
export function lateSplitAccounts(date: IsoDate, lines: readonly SplitLine[], categories: readonly InboxCategory[], bankSide: BankSide | null): LateAccount[] {
  const accounts = [...new Set(lines.map((line) => line.account))];
  return [...accounts.flatMap((account) => lateAccounts(date, categories.find((category) => category.value === account) ?? null, null)), ...lateAccounts(date, null, bankSide)];
}

/** gl-node's own list of them (`notOpen`), in the same order and words; null when one was never opened, which opening earlier can't fix. */
export function lateFromNode(notOpen: readonly { account: string; openedOn: IsoDate | null }[], categories: readonly InboxCategory[], bankSide: BankSide | null): LateAccount[] | null {
  const late: LateAccount[] = [];
  for (const { account, openedOn } of notOpen) {
    if (openedOn === null) return null;
    const label = account === bankSide?.name ? bankSide.label : (categories.find((category) => category.value === account)?.label ?? shownPathUnderRoot(NO_NAMES, account));
    late.push({ name: account, label, openedOn });
  }
  return late.length === 0 ? null : late.sort((first, second) => Number(first.name === bankSide?.name) - Number(second.name === bankSide?.name));
}
