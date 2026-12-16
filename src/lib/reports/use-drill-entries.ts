"use client";

import { JournalEntryFragmentDoc, JournalEntryWithLineKeysFragmentDoc } from "@/graphql/generated/ledger/drill-down";
import { aliasedAnswers, aliasedRequests, type AliasedField } from "@/lib/gl-node/aliased-requests";
import { useLedgerLoad, type LedgerLoad } from "@/lib/gl-node/use-ledger-load";
import type { LedgerRequest } from "@/lib/gl-node/use-ledger-query";
import type { IsoDate } from "@/lib/reports/dates";
import { JOURNAL_PAGE_SIZE, LINE_KEYS_PAGE_SIZE, type DrillJournalEntry } from "@/lib/reports/drill-down";

const ARGUMENTS = [
  { name: "account", type: "String!" },
  { name: "from", type: "Date" },
  { name: "to", type: "Date" },
  { name: "limit", type: "Int!" },
  { name: "offset", type: "Int!" }
] as const;

/** What a page of the journal is asked for, and its most rows at the price of a report. */
type JournalSource = { aliased: AliasedField<DrillJournalEntry>; pageSize: number };

const JOURNAL: JournalSource = { aliased: { operationName: "DrillDownEntries", field: "journal", fragment: JournalEntryFragmentDoc, arguments: ARGUMENTS }, pageSize: JOURNAL_PAGE_SIZE };
// For one project's entries: each line's own keys too, in smaller pages.
const JOURNAL_WITH_LINE_KEYS: JournalSource = { aliased: { operationName: "ProjectDrillDownEntries", field: "journal", fragment: JournalEntryWithLineKeysFragmentDoc, arguments: ARGUMENTS }, pageSize: LINE_KEYS_PAGE_SIZE };

/** The days a drill-down covers: the Profit and Loss column's range, or up to the Balance Sheet column's date. */
export type DrillRange = { from: IsoDate | null; to: IsoDate };

/**
 * Every journal entry posting to each of `accounts` in the range, through
 * `send`. The first pages of up to seven accounts go in one request
 * (gl-node's query cost); an account whose page came back full is asked
 * again from where it ended, until none is. With `lineKeys`, each line
 * comes with its own keys (a project's), in pages of fewer rows.
 */
export async function loadJournalPages(
  send: (requests: LedgerRequest[]) => Promise<unknown[]>,
  accounts: readonly string[],
  range: DrillRange,
  lineKeys = false
): Promise<Map<string, DrillJournalEntry[]>> {
  const { aliased, pageSize } = lineKeys ? JOURNAL_WITH_LINE_KEYS : JOURNAL;
  const collected = new Map<string, DrillJournalEntry[]>(accounts.map((account) => [account, []]));
  let pending = accounts.map((account) => ({ account, offset: 0 }));
  while (pending.length > 0) {
    const askings = pending.map(({ account, offset }) => ({ account, from: range.from, to: range.to, limit: pageSize, offset }));
    const pages = aliasedAnswers<DrillJournalEntry[]>(await send(aliasedRequests(aliased, askings)));
    pending = pending.flatMap((asking, index) => {
      collected.get(asking.account)?.push(...pages[index]);
      return pages[index].length === pageSize ? [{ account: asking.account, offset: asking.offset + pageSize }] : [];
    });
  }
  return collected;
}

export type DrillEntriesState = {
  /** Each account's entries in the range, oldest first as gl-node gives them; null until every page is in. */
  entries: Map<string, DrillJournalEntry[]> | null;
  error: unknown;
  retry: () => void;
};

const loadDrill: LedgerLoad<Map<string, DrillJournalEntry[]>> = (send, asked) => {
  const [accounts, from, to, lineKeys] = JSON.parse(asked) as [string[], IsoDate | null, IsoDate, boolean];
  return loadJournalPages(send, accounts, { from, to }, lineKeys);
};

/**
 * Every journal entry posting to each of `accounts` in the range (see
 * {@link loadJournalPages}). A failure fails it all: no drill-down shows
 * part of an account's entries.
 */
export function useDrillEntries(accounts: readonly string[], range: DrillRange, lineKeys = false): DrillEntriesState {
  const loaded = useLedgerLoad(loadDrill, JSON.stringify([accounts, range.from, range.to, lineKeys]));
  return { entries: loaded.data, error: loaded.error, retry: loaded.retry };
}
