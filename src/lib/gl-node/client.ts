import type { DocumentTypeDecoration } from "@graphql-typed-document-node/core";

import { rereadEverything } from "@/lib/gl-node/rereads";

/** Where a request goes and the key it carries as `X-Api-Key`. */
export type GlNodeEndpoint = {
  url: string;
  apiKey: string;
};

/**
 * What went wrong, sorted so a screen can say something useful:
 * - `unauthorized`: HTTP 401. The key is refused, or the node does not serve
 *   that ledger name (it answers both alike).
 * - `forbidden`: the key is known but its role is too low (`FORBIDDEN`).
 * - `unreachable`: no answer reached the page: the node is down, the browser
 *   refused the call (CORS), or an HTTPS page called a plain-HTTP node.
 *   Browsers do not tell these apart.
 * - `httpStatus`: any other non-success HTTP status.
 * - `rateLimited`: too many requests from this address (HTTP 429, `RATE_LIMITED`);
 *   gl-node allows 60 GraphQL requests a minute per client address, counted
 *   separately for each company and for the node endpoint.
 * - `graphql`: the node answered with a GraphQL error (`code` when it gave one).
 * - `invalidResponse`: the answer was not GraphQL's JSON shape.
 */
/**
 * `timeout` and `writeTimeout`: the request ran past the node's time limit
 * (gl-node 0.8.0's 504, `REQUEST_TIMEOUT`); its work may still be running,
 * and a write may still land, so it's never sent again at once.
 */
export type GlNodeErrorKind = "unauthorized" | "forbidden" | "rateLimited" | "unreachable" | "httpStatus" | "graphql" | "invalidResponse" | "timeout" | "writeTimeout";

export class GlNodeError extends Error {
  readonly kind: GlNodeErrorKind;
  readonly status: number | null;
  readonly code: string | null;
  /**
   * The error's other extension values that are text or null, by name:
   * gl-node 0.10.0's `currentTxid` beside `NOT_CURRENT`, `assertionAccount`
   * and `assertionDate` beside `BREAKS_BALANCE_ASSERTION`.
   */
  readonly details: Readonly<Record<string, string | null>>;

  constructor(
    kind: GlNodeErrorKind,
    message: string,
    options: { status?: number | null; code?: string | null; details?: Record<string, string | null>; cause?: unknown } = {}
  ) {
    super(message, { cause: options.cause });
    this.name = "GlNodeError";
    this.kind = kind;
    this.status = options.status ?? null;
    this.code = options.code ?? null;
    this.details = options.details ?? {};
  }
}

/** The node's base URL without trailing slashes. */
export function normalizeNodeUrl(nodeUrl: string): string {
  return nodeUrl.trim().replace(/\/+$/, "");
}

/** A company's books: `<node>/ledgers/<name>/graphql`. */
export function ledgerEndpointUrl(nodeUrl: string, ledgerName: string): string {
  return `${normalizeNodeUrl(nodeUrl)}/ledgers/${encodeURIComponent(ledgerName)}/graphql`;
}

/** The node endpoint, for the operator key only: `<node>/node/graphql`. */
export function nodeEndpointUrl(nodeUrl: string): string {
  return `${normalizeNodeUrl(nodeUrl)}/node/graphql`;
}

type GraphqlErrorPayload = {
  message?: unknown;
  extensions?: Record<string, unknown> | null;
};

type GraphqlResponsePayload<Result> = {
  data?: Result | null;
  errors?: GraphqlErrorPayload[] | null;
};

// gl-node 0.8.0's code for a request that ran past its time limit (HTTP 504).
const REQUEST_TIMEOUT = "REQUEST_TIMEOUT";

/** Whether a failure is a read that ran past the node's time limit: *Try again* waits a moment (docs/parity/app-shell.md). */
export function isReadTimeout(error: unknown): boolean {
  return error instanceof GlNodeError && error.kind === "timeout";
}

function errorCode(error: GraphqlErrorPayload): string | null {
  const code = error.extensions?.code;
  return typeof code === "string" ? code : null;
}

function errorDetails(error: GraphqlErrorPayload): Record<string, string | null> {
  const details: Record<string, string | null> = {};
  for (const [name, value] of Object.entries(error.extensions ?? {})) {
    if (name !== "code" && (typeof value === "string" || value === null)) details[name] = value;
  }
  return details;
}

function errorMessage(error: GraphqlErrorPayload): string {
  return typeof error.message === "string" && error.message.trim() !== "" ? error.message : "The node refused the request.";
}

/**
 * Sends one generated GraphQL operation to gl-node with plain `fetch`.
 * Resolves with the operation's typed `data`; rejects with a `GlNodeError`.
 * A response carrying errors is a failure even when it also carries data:
 * no screen shows half an answer. `signal` cancels the request (a screen
 * left, a filter changed); a cancelled request rejects with the signal's
 * reason, never a `GlNodeError`.
 */
export async function requestGraphql<Result, Variables>(
  endpoint: GlNodeEndpoint,
  document: DocumentTypeDecoration<Result, Variables> & { toString(): string },
  variables?: Variables,
  fetchImplementation: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<Result> {
  let response: Response;
  try {
    response = await fetchImplementation(endpoint.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "X-Api-Key": endpoint.apiKey
      },
      body: JSON.stringify({ query: document.toString(), variables: variables ?? {} }),
      signal
    });
  } catch (cause) {
    if (signal?.aborted) throw signal.reason;
    throw new GlNodeError("unreachable", "The node could not be reached.", { cause });
  }

  if (response.status === 401) {
    throw new GlNodeError("unauthorized", "The key was not accepted.", { status: 401 });
  }

  if (response.status === 429) {
    throw new GlNodeError("rateLimited", "Too many requests to the node.", { status: 429, code: "RATE_LIMITED" });
  }

  let payload: GraphqlResponsePayload<Result>;
  try {
    payload = (await response.json()) as GraphqlResponsePayload<Result>;
  } catch (cause) {
    if (!response.ok) {
      throw new GlNodeError("httpStatus", `The node answered with HTTP ${response.status}.`, { status: response.status, cause });
    }
    throw new GlNodeError("invalidResponse", "The node's answer could not be read.", { status: response.status, cause });
  }

  const errors = Array.isArray(payload?.errors) ? payload.errors : [];
  if (errors.length > 0) {
    const forbidden = errors.find((error) => errorCode(error) === "FORBIDDEN");
    if (forbidden) {
      throw new GlNodeError("forbidden", errorMessage(forbidden), { status: response.status, code: "FORBIDDEN" });
    }
    const timedOut = errors.find((error) => errorCode(error) === REQUEST_TIMEOUT);
    if (timedOut) {
      // A write that may still land: every screen reads again, to show what's in the books.
      const write = /^\s*mutation\b/.test(document.toString());
      if (write) rereadEverything();
      throw new GlNodeError(write ? "writeTimeout" : "timeout", errorMessage(timedOut), { status: response.status, code: REQUEST_TIMEOUT });
    }
    const [firstError] = errors;
    throw new GlNodeError("graphql", errorMessage(firstError), {
      status: response.status,
      code: errorCode(firstError),
      details: errorDetails(firstError)
    });
  }

  if (!response.ok) {
    throw new GlNodeError("httpStatus", `The node answered with HTTP ${response.status}.`, { status: response.status });
  }

  if (payload?.data === undefined || payload.data === null) {
    throw new GlNodeError("invalidResponse", "The node's answer had no data.", { status: response.status });
  }

  return payload.data;
}
