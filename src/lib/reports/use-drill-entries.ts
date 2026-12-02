"use client";

import { JournalEntryFragmentDoc, type JournalEntryFragment } from "@/graphql/generated/ledger/drill-down";
import { aliasedAnswers, aliasedRequests, type AliasedField } from "@/lib/gl-node/aliased-requests";
import { useLedgerLoad, type LedgerLoad } from "@/lib/gl-node/use-ledger-load";
import type { LedgerRequest } from "@/lib/gl-node/use-ledger-query";
import type { IsoDate } from "@/lib/reports/dates";
import { JOURNAL_PAGE_SIZE } from "@/lib/reports/drill-down";

const JOURNAL: AliasedField<JournalEntryFragment> = {
  operationName: "DrillDownEntries",
  field: "journal",
  fragment: JournalEntryFragmentDoc,
  arguments: [
    { name: "account", type: "String!" },
    { name: "from", type: "Date" },
    { name: "to", type: "Date" },
    { name: "limit", type: "Int!" },
    { name: "offset", type: "Int!" }
  ]
};

/** The days a drill-down covers: the Profit and Loss column's range, or up to the Balance Sheet column's date. */
export type DrillRange = { from: IsoDate | null; to: IsoDate };

/**
 * Every journal entry posting to each of `accounts` in the range, through
 * `send`. The first pages of up to seven accounts go in one request
 * (gl-node's query cost); an account whose page came back full is asked
 * again from where it ended, until none is.
 */
export async function loadJournalPages(
  send: (requests: LedgerRequest[]) => Promise<unknown[]>,
  accounts: readonly string[],
  range: DrillRange
): Promise<Map<string, JournalEntryFragment[]>> {
  const collected = new Map<string, JournalEntryFragment[]>(accounts.map((account) => [account, []]));
  let pending = accounts.map((account) => ({ account, offset: 0 }));
  while (pending.length > 0) {
    const askings = pending.map(({ account, offset }) => ({ account, from: range.from, to: range.to, limit: JOURNAL_PAGE_SIZE, offset }));
    const pages = aliasedAnswers<JournalEntryFragment[]>(await send(aliasedRequests(JOURNAL, askings)));
    pending = pending.flatMap((asking, index) => {
      collected.get(asking.account)?.push(...pages[index]);
      return pages[index].length === JOURNAL_PAGE_SIZE ? [{ account: asking.account, offset: asking.offset + JOURNAL_PAGE_SIZE }] : [];
    });
  }
  return collected;
}

export type DrillEntriesState = {
  /** Each account's entries in the range, oldest first as gl-node gives them; null until every page is in. */
  entries: Map<string, JournalEntryFragment[]> | null;
  error: unknown;
  retry: () => void;
};

const loadDrill: LedgerLoad<Map<string, JournalEntryFragment[]>> = (send, asked) => {
  const [accounts, from, to] = JSON.parse(asked) as [string[], IsoDate | null, IsoDate];
  return loadJournalPages(send, accounts, { from, to });
};

/**
 * Every journal entry posting to each of `accounts` in the range (see
 * {@link loadJournalPages}). A failure fails it all: no drill-down shows
 * part of an account's entries.
 */
export function useDrillEntries(accounts: readonly string[], range: DrillRange): DrillEntriesState {
  const loaded = useLedgerLoad(loadDrill, JSON.stringify([accounts, range.from, range.to]));
  return { entries: loaded.data, error: loaded.error, retry: loaded.retry };
}
