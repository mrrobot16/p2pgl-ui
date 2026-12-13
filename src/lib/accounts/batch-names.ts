import { shownName, shownNameProblem, type AccountNames } from "@/lib/accounts/account-display";

/**
 * *Batch edit* on the chart of accounts (docs/parity/chart-of-accounts.md,
 * *Batch edit*): every account row shown gets its name in a text box,
 * checked together and saved with `updateAccount` (`ui-name`), one call per
 * name changed. The Beancount names never change.
 */

/** What's typed in each box, by the account's Beancount name; a box not typed in isn't in it. */
export type BatchDrafts = Readonly<Record<string, string>>;

/** A name to save: the account and its new name, trimmed. */
export type BatchChange = { name: string; typed: string };

/** The names changed: typed, and different from the name shown once trimmed (an emptied box is a change, to be refused). */
export function batchChanges(drafts: BatchDrafts, names: AccountNames): BatchChange[] {
  return Object.entries(drafts)
    .map(([name, draft]) => ({ name, typed: draft.trim() }))
    .filter((change) => change.typed !== shownName(names, change.name));
}

function parentOf(name: string): string {
  return name.slice(0, name.lastIndexOf(":"));
}

/**
 * What's wrong with each change, by account: step 36's refusals, against
 * the names as they'd be after saving. Two accounts typed alike under one
 * parent are both refused; two names swapped aren't.
 */
export function batchProblems(changes: readonly BatchChange[], names: AccountNames, accounts: readonly string[]): Record<string, string> {
  const after = new Map(names);
  for (const change of changes) after.set(change.name, change.typed);
  const problems: Record<string, string> = {};
  for (const change of changes) {
    const problem = shownNameProblem(change.typed, parentOf(change.name), after, accounts, change.name);
    if (problem) problems[change.name] = problem;
  }
  return problems;
}

/** The toast after saving: *Updated 3 accounts*, *Updated 1 account*; failing partway, *Updated 3 of 5 accounts*. */
export function batchSavedMessage(saved: number, total: number = saved): string {
  const accounts = total === 1 ? "account" : "accounts";
  return saved === total ? `Updated ${saved} ${accounts}` : `Updated ${saved} of ${total} ${accounts}`;
}
