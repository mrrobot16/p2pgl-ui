"use client";

import { useEffect, useState } from "react";

import { JournalEntryFragmentDoc, type JournalEntryFragment } from "@/graphql/generated/ledger";
import { useCompanies } from "@/lib/companies/use-companies";
import { aliasedAnswers, aliasedRequests, type AliasedField } from "@/lib/gl-node/aliased-requests";
import { sendLedgerRequests, type LedgerRequest } from "@/lib/gl-node/use-ledger-query";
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

type Loaded = { key: string; attempt: number; entries: Map<string, JournalEntryFragment[]> | null; error: unknown };

export type DrillEntriesState = {
  /** Each account's entries in the range, oldest first as gl-node gives them; null until every page is in. */
  entries: Map<string, JournalEntryFragment[]> | null;
  error: unknown;
  retry: () => void;
};

// The entries behind each drill-down opened, for this page's life.
const remembered = new Map<string, Map<string, JournalEntryFragment[]>>();

/**
 * Every journal entry posting to each of `accounts` in the range (see
 * {@link loadJournalPages}). A failure fails it all: no drill-down shows
 * part of an account's entries.
 */
export function useDrillEntries(accounts: readonly string[], range: DrillRange): DrillEntriesState {
  const { active } = useCompanies();
  const askedKey = JSON.stringify([accounts, range.from, range.to]);
  const key = active ? `${active.identifier}\n${askedKey}` : null;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);
  const retry = () => setAttempt((current) => current + 1);

  useEffect(() => {
    if (!active || key === null || remembered.has(key)) return;
    const company = active;
    const controller = new AbortController();
    const [asked, from, to] = JSON.parse(askedKey) as [string[], IsoDate | null, IsoDate];
    const send = (requests: LedgerRequest[]) => sendLedgerRequests(company, requests, controller.signal);

    loadJournalPages(send, asked, { from, to }).then(
      (entries) => {
        remembered.set(key, entries);
        setLoaded({ key, attempt, entries, error: null });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setLoaded({ key, attempt, entries: null, error });
      }
    );
    return () => controller.abort();
  }, [active, askedKey, attempt, key]);

  const known = key === null ? undefined : remembered.get(key);
  if (known) return { entries: known, error: null, retry };
  if (loaded !== null && loaded.key === key && loaded.attempt === attempt) return { entries: loaded.entries, error: loaded.error, retry };
  return { entries: null, error: null, retry };
}
