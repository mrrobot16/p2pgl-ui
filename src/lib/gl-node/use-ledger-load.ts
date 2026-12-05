"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import { useCompanies } from "@/lib/companies/use-companies";
import { rereadCount, subscribeToRereads } from "@/lib/gl-node/rereads";
import { sendLedgerRequests, type LedgerRequest } from "@/lib/gl-node/use-ledger-query";

/** Sends requests to the active company's ledger together, answers in order. */
export type LedgerSend = (requests: LedgerRequest[]) => Promise<unknown[]>;

/**
 * A load of several rounds (pages asked until one comes back short).
 * `asked` is everything it depends on, as JSON: the same `asked` is the
 * same load. Keep the function at module level, so it stays the same.
 */
export type LedgerLoad<Result> = (send: LedgerSend, asked: string) => Promise<Result>;

export type LedgerLoadState<Result> = {
  /** The result, once every round is in; while a new load runs, the last result shown. */
  data: Result | null;
  receivedAt: Date | null;
  error: unknown;
  /** This load's result hasn't arrived yet. */
  loading: boolean;
  retry: () => void;
};

type Loaded = { key: string; attempt: number; data: unknown; error: unknown; receivedAt: Date | null };

// The result of each load, for this page's life.
const remembered = new Map<string, { data: unknown; receivedAt: Date }>();

/**
 * Runs `load` against the active company's ledger whenever the screen
 * opens, `asked` changes, or *Try again*, showing the last result of the
 * same load meanwhile, and cancelling a load no longer wanted. A failure fails it
 * all: no screen shows part of a load. With `keepPrevious`, the last
 * result stays while a new load runs (a list given a new range); without,
 * there is none until it's in. Use it only under the company gate.
 */
export function useLedgerLoad<Result>(load: LedgerLoad<Result>, asked: string, { keepPrevious = false }: { keepPrevious?: boolean } = {}): LedgerLoadState<Result> {
  const { active } = useCompanies();
  const key = active ? `${active.identifier}\n${asked}` : null;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [tries, setTries] = useState(0);
  // A write that timed out asks every screen to read again (src/lib/gl-node/rereads.ts): another attempt.
  const rereads = useSyncExternalStore(subscribeToRereads, rereadCount, () => 0);
  const attempt = tries + rereads;
  const retry = () => setTries((current) => current + 1);

  useEffect(() => {
    if (!active || key === null) return;
    const company = active;
    const controller = new AbortController();
    const send: LedgerSend = (requests) => sendLedgerRequests(company, requests, controller.signal);
    load(send, asked).then(
      (data) => {
        const receivedAt = new Date();
        remembered.set(key, { data, receivedAt });
        setLoaded({ key, attempt, data, error: null, receivedAt });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setLoaded({ key, attempt, data: null, error, receivedAt: null });
      }
    );
    return () => controller.abort();
  }, [active, asked, attempt, key, load]);

  if (loaded !== null && loaded.key === key && loaded.attempt === attempt) {
    return { data: loaded.data as Result | null, receivedAt: loaded.receivedAt, error: loaded.error, loading: false, retry };
  }
  // Loading again (the screen opened again): the last result for the same load shows meanwhile.
  const known = key === null ? undefined : remembered.get(key);
  if (known) return { data: known.data as Result, receivedAt: known.receivedAt, error: null, loading: true, retry };
  const previous = keepPrevious && loaded !== null && loaded.error === null ? loaded : null;
  return { data: (previous?.data as Result | undefined) ?? null, receivedAt: previous?.receivedAt ?? null, error: null, loading: true, retry };
}
