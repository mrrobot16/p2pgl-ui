"use client";

import type { DocumentTypeDecoration } from "@graphql-typed-document-node/core";
import { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";

import { useCompanies } from "@/lib/companies/use-companies";
import { rereadCount, subscribeToRereads } from "@/lib/gl-node/rereads";
import { ledgerEndpointUrl, requestGraphql } from "@/lib/gl-node/client";

type LedgerDocument<Result, Variables> = DocumentTypeDecoration<Result, Variables> & { toString(): string };

/** One request to a company's ledger: a generated operation's text (or one built from a generated fragment) and its variables. */
export type LedgerRequest = { operation: string; variables: Record<string, unknown> };

// `attempt` tells an answer to *Try again* from the failure before it;
// `asked` is what the screen said it asked when it sent the question.
type Answer = { key: string; attempt: number; data: unknown[] | null; error: unknown; receivedAt: Date | null; asked: unknown };

// The last answer to each question, for this page's life. A question is the
// company, the operations and their variables, so one company's answers
// never show under another (and switching companies reloads the page anyway).
const answers = new Map<string, { data: unknown[]; receivedAt: Date; asked: unknown }>();

export type LedgerQueryState<Result, Asked = undefined> = {
  /** The answer to show: this question's, or while it loads, the last one shown. */
  data: Result | null;
  /** When `data` arrived. */
  receivedAt: Date | null;
  /** Why this question failed, or null. */
  error: unknown;
  /** This question's answer hasn't arrived yet. */
  loading: boolean;
  /** Asks the same question again (after a failure). */
  retry: () => void;
  /**
   * What `data` answers, as the screen described its question when it was
   * sent (`useLedgerQueries`' `asked`): while a new question loads, the
   * last answer shows under its own headings, not the new ones. Null
   * without `data`.
   */
  askedWith: Asked | null;
};

/** Sends `operation` as it is: requestGraphql only reads a document's text. */
function asDocument(operation: string): LedgerDocument<unknown, Record<string, unknown>> {
  return { toString: () => operation };
}

/** Where a company's ledger answers, and the key it takes. */
export type LedgerCompany = { nodeUrl: string; ledgerName: string; apiKey: string };

/**
 * Sends `requests` to a company's ledger together; resolves with their
 * answers in order, or rejects with the first failure (cancelling the
 * rest). `signal` cancels them all.
 */
export async function sendLedgerRequests(company: LedgerCompany, requests: readonly LedgerRequest[], signal: AbortSignal): Promise<unknown[]> {
  const endpoint = { url: ledgerEndpointUrl(company.nodeUrl, company.ledgerName), apiKey: company.apiKey };
  const together = new AbortController();
  const cancel = () => together.abort(signal.reason);
  signal.addEventListener("abort", cancel, { once: true });
  try {
    return await Promise.all(requests.map((request) => requestGraphql(endpoint, asDocument(request.operation), request.variables, fetch, together.signal)));
  } catch (error) {
    together.abort();
    throw signal.aborted ? signal.reason : error;
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}

/**
 * Asks the active company's ledger one question made of `requests`, sent
 * together; the answers come back in the same order. Screens send one
 * request (the performance skill, section 2). It asks again whenever the
 * screen opens or the requests change, showing the last answer meanwhile;
 * a question no longer wanted (the screen left, a filter changed) is
 * cancelled, every request of it. If one request fails, the question
 * fails and the rest are cancelled: no screen shows part of an answer.
 * Use it only under the company gate, where a company is active. `asked`
 * describes the question for the screen (a report's columns and their
 * labels); it comes back as `askedWith` beside the answer it went with.
 */
export function useLedgerQueries<Asked = undefined>(requests: readonly LedgerRequest[], asked?: Asked): LedgerQueryState<unknown[], Asked> {
  const { active } = useCompanies();
  const requestsKey = JSON.stringify(requests.map((request) => [request.operation, request.variables]));
  const key = active ? `${active.identifier}\n${requestsKey}` : null;
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [tries, setTries] = useState(0);
  // A write that timed out asks every screen to read again (src/lib/gl-node/rereads.ts): another attempt.
  const rereads = useSyncExternalStore(subscribeToRereads, rereadCount, () => 0);
  const attempt = tries + rereads;
  const retry = () => setTries((current) => current + 1);
  // Read when the question is sent, so a new description alone asks nothing again.
  const askedNow = useEffectEvent((): unknown => asked);

  useEffect(() => {
    if (!active || key === null) return;
    const controller = new AbortController();
    const askedWhenSent = askedNow();
    const sent = (JSON.parse(requestsKey) as [string, Record<string, unknown>][]).map(([operation, variables]) => ({ operation, variables }));
    sendLedgerRequests(active, sent, controller.signal).then(
      (data) => {
        const receivedAt = new Date();
        answers.set(key, { data, receivedAt, asked: askedWhenSent });
        setAnswer({ key, attempt, data, error: null, receivedAt, asked: askedWhenSent });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setAnswer({ key, attempt, data: null, error, receivedAt: null, asked: askedWhenSent });
      }
    );
    return () => controller.abort();
  }, [active, attempt, key, requestsKey]);

  if (answer !== null && answer.key === key && answer.attempt === attempt) {
    if (answer.error === null) return { data: answer.data, receivedAt: answer.receivedAt, error: null, loading: false, retry, askedWith: answer.asked as Asked };
    return { data: null, receivedAt: null, error: answer.error, loading: false, retry, askedWith: null };
  }
  const remembered = key === null ? undefined : answers.get(key);
  if (remembered) return { data: remembered.data, receivedAt: remembered.receivedAt, error: null, loading: true, retry, askedWith: remembered.asked as Asked };
  const previous = answer !== null && answer.error === null ? answer : null;
  return { data: previous?.data ?? null, receivedAt: previous?.receivedAt ?? null, error: null, loading: true, retry, askedWith: previous === null ? null : (previous.asked as Asked) };
}

/** Asks the active company's ledger one generated GraphQL question, the screen's one request; `asked` as in {@link useLedgerQueries}. */
export function useLedgerQuery<Result, Variables extends Record<string, unknown>, Asked = undefined>(document: LedgerDocument<Result, Variables>, variables: Variables, asked?: Asked): LedgerQueryState<Result, Asked> {
  const state = useLedgerQueries([{ operation: document.toString(), variables }], asked);
  return { ...state, data: state.data === null ? null : (state.data[0] as Result) };
}
