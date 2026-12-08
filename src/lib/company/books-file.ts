import { LedgerHealthDocument } from "@/graphql/generated/ledger/health";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { GlNodeError, ledgerEndpointUrl, normalizeNodeUrl, requestGraphql } from "@/lib/gl-node/client";
import type { LedgerCompany } from "@/lib/gl-node/use-ledger-query";
import { todayIsoDate } from "@/lib/reports/dates";

// The books as a Beancount file (docs/parity/export-data.md): gl-node
// 0.9.0's `GET /ledgers/<name>/ledger.bean`, a plain request, not GraphQL.

export const OLD_NODE_MESSAGE = "This node can't export the books yet. It needs gl-node 0.9.0 or later.";

/** The node takes the key but doesn't know the file's address: it's older than 0.9.0. */
const OLD_NODE = "NO_BOOKS_FILE";

export function booksFileUrl(nodeUrl: string, ledgerName: string): string {
  return `${normalizeNodeUrl(nodeUrl)}/ledgers/${encodeURIComponent(ledgerName)}/ledger.bean`;
}

/** The name the app saves the file under: a page on another address can't read the one gl-node gives. */
export function booksFileName(ledgerName: string, now: Date = new Date()): string {
  return `${ledgerName}-${todayIsoDate(now)}.bean`;
}

/** gl-node's refusal, when the answer holds one: `{ errors: [{ message, extensions: { code } }] }`. */
async function refusalIn(response: Response): Promise<{ message: string; code: string } | null> {
  try {
    const payload = (await response.json()) as { errors?: { message?: unknown; extensions?: { code?: unknown } | null }[] } | null;
    const first = payload?.errors?.[0];
    const code = first?.extensions?.code;
    return typeof first?.message === "string" && typeof code === "string" ? { message: first.message, code } : null;
  } catch {
    return null;
  }
}

/**
 * A 401 from the file's address: the key is refused, or the node is older
 * than 0.9.0 (it asks any address it doesn't know for the operator key).
 * A small question with the same key tells which; its own failure is the
 * one to report.
 */
async function explainUnauthorized(company: LedgerCompany, signal: AbortSignal, fetchImplementation: typeof fetch): Promise<never> {
  await requestGraphql({ url: ledgerEndpointUrl(company.nodeUrl, company.ledgerName), apiKey: company.apiKey }, LedgerHealthDocument, undefined, fetchImplementation, signal);
  throw new GlNodeError("httpStatus", OLD_NODE_MESSAGE, { status: 401, code: OLD_NODE });
}

/**
 * The company's books, byte for byte as gl-node sends them. Rejects with a
 * `GlNodeError`, as `requestGraphql` does; a cancelled request rejects
 * with the signal's reason.
 */
export async function fetchBooksFile(company: LedgerCompany, signal: AbortSignal, fetchImplementation: typeof fetch = fetch): Promise<Blob> {
  try {
    const response = await fetchImplementation(booksFileUrl(company.nodeUrl, company.ledgerName), { headers: { "X-Api-Key": company.apiKey }, cache: "no-store", signal });
    if (response.ok) return await response.blob();
    const { status } = response;
    if (status === 401) return await explainUnauthorized(company, signal, fetchImplementation);
    if (status === 429) throw new GlNodeError("rateLimited", "Too many requests to the node.", { status, code: "RATE_LIMITED" });
    const refusal = await refusalIn(response);
    if (refusal === null) throw new GlNodeError("httpStatus", `The node answered with HTTP ${status}.`, { status, code: status === 404 ? OLD_NODE : null });
    throw new GlNodeError(refusal.code === "REQUEST_TIMEOUT" ? "timeout" : "graphql", refusal.message, { status, code: refusal.code });
  } catch (error) {
    if (signal.aborted) throw signal.reason;
    if (error instanceof GlNodeError) throw error;
    throw new GlNodeError("unreachable", "The node could not be reached.", { cause: error });
  }
}

/** What the card says when the file can't be had. */
export function booksFileMessage(error: unknown, nodeUrl: string): string {
  if (error instanceof GlNodeError && error.code === OLD_NODE) return OLD_NODE_MESSAGE;
  return connectionErrorMessage(error, nodeUrl);
}
