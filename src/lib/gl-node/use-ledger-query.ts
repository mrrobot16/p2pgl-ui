"use client";

import type { DocumentTypeDecoration } from "@graphql-typed-document-node/core";
import { useEffect, useState } from "react";

import { useCompanies } from "@/lib/companies/use-companies";
import { ledgerEndpointUrl, requestGraphql } from "@/lib/gl-node/client";

type LedgerDocument<Result, Variables> = DocumentTypeDecoration<Result, Variables> & { toString(): string };

/** One request to a company's ledger: a generated operation's text (or one built from a generated fragment) and its variables. */
export type LedgerRequest = { operation: string; variables: Record<string, unknown> };

// `attempt` tells an answer to *Try again* from the failure before it.
type Answer = { key: string; attempt: number; data: unknown[] | null; error: unknown; receivedAt: Date | null };

// The last answer to each question, for this page's life. A question is the
// company, the operations and their variables, so one company's answers
// never show under another (and switching companies reloads the page anyway).
const answers = new Map<string, { data: unknown[]; receivedAt: Date }>();

export type LedgerQueryState<Result> = {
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
 * together; the answers come back in the same order. Most screens send one
 * request (the performance skill, section 2); a report with many columns
 * sends a few, as gl-node's query cost allows. It asks again whenever the
 * screen opens or the requests change, showing the last answer meanwhile;
 * a question no longer wanted (the screen left, a filter changed) is
 * cancelled, every request of it. If one request fails, the question
 * fails and the rest are cancelled: no screen shows part of an answer.
 * Use it only under the company gate, where a company is active.
 */
export function useLedgerQueries(requests: readonly LedgerRequest[]): LedgerQueryState<unknown[]> {
  const { active } = useCompanies();
  const requestsKey = JSON.stringify(requests.map((request) => [request.operation, request.variables]));
  const key = active ? `${active.identifier}\n${requestsKey}` : null;
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [attempt, setAttempt] = useState(0);
  const retry = () => setAttempt((current) => current + 1);

  useEffect(() => {
    if (!active || key === null) return;
    const controller = new AbortController();
    const sent = (JSON.parse(requestsKey) as [string, Record<string, unknown>][]).map(([operation, variables]) => ({ operation, variables }));
    sendLedgerRequests(active, sent, controller.signal).then(
      (data) => {
        const receivedAt = new Date();
        answers.set(key, { data, receivedAt });
        setAnswer({ key, attempt, data, error: null, receivedAt });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setAnswer({ key, attempt, data: null, error, receivedAt: null });
      }
    );
    return () => controller.abort();
  }, [active, attempt, key, requestsKey]);

  if (answer !== null && answer.key === key && answer.attempt === attempt) {
    if (answer.error === null) return { data: answer.data, receivedAt: answer.receivedAt, error: null, loading: false, retry };
    return { data: null, receivedAt: null, error: answer.error, loading: false, retry };
  }
  const remembered = key === null ? undefined : answers.get(key);
  if (remembered) return { data: remembered.data, receivedAt: remembered.receivedAt, error: null, loading: true, retry };
  const previous = answer !== null && answer.error === null ? answer : null;
  return { data: previous?.data ?? null, receivedAt: previous?.receivedAt ?? null, error: null, loading: true, retry };
}

/** Asks the active company's ledger one generated GraphQL question, the screen's one request. */
export function useLedgerQuery<Result, Variables extends Record<string, unknown>>(document: LedgerDocument<Result, Variables>, variables: Variables): LedgerQueryState<Result> {
  const state = useLedgerQueries([{ operation: document.toString(), variables }]);
  return { ...state, data: state.data === null ? null : (state.data[0] as Result) };
}
