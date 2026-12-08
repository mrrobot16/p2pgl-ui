import { describe, expect, test } from "bun:test";

import { COMPANY_NOT_SERVED_MESSAGE, READ_TIMEOUT_MESSAGE } from "@/lib/companies/connection-messages";
import { OLD_NODE_MESSAGE, booksFileMessage, booksFileName, booksFileUrl, fetchBooksFile } from "@/lib/company/books-file";

const company = { nodeUrl: "https://ledger.example.com/", ledgerName: "acme", apiKey: "test-key-0123456789" };
const BOOKS = '2026-01-01 open Assets:Café USD\n';

function answering(respond: () => Response | Promise<Response>, calls: { url: string; init?: RequestInit }[] = []): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    return respond();
  }) as typeof fetch;
}

const refusal = (status: number, code: string, message: string) => new Response(JSON.stringify({ errors: [{ message, extensions: { code } }] }), { status });

async function messageFor(respond: () => Response | Promise<Response>): Promise<string> {
  try {
    await fetchBooksFile(company, new AbortController().signal, answering(respond));
  } catch (error) {
    return booksFileMessage(error, "the node");
  }
  throw new Error("expected the request to fail");
}

describe("the books as a file", () => {
  test("named by the Company ID and the day on this computer", () => {
    expect(booksFileName("acme-books", new Date(2026, 11, 8, 23, 59))).toBe("acme-books-2026-12-08.bean");
  });

  test("asked with the key in a header, never in the address; the bytes come back as sent", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const file = await fetchBooksFile(company, new AbortController().signal, answering(() => new Response(BOOKS), calls));
    expect(await file.text()).toBe(BOOKS);
    expect(calls.map((call) => call.url)).toEqual(["https://ledger.example.com/ledgers/acme/ledger.bean"]);
    expect(new Headers(calls[0].init?.headers).get("X-Api-Key")).toBe(company.apiKey);
    expect(booksFileUrl("http://127.0.0.1:4000", "a/b")).toBe("http://127.0.0.1:4000/ledgers/a%2Fb/ledger.bean");
  });

  test("a node before 0.9.0 answers 401 to a key it takes elsewhere; a key refused there too is refused", async () => {
    const oldNode = [new Response(null, { status: 401 }), Response.json({ data: { health: { status: "ok", version: "0.8.0" } } })];
    expect(await messageFor(() => oldNode.shift() ?? new Response(null, { status: 500 }))).toBe(OLD_NODE_MESSAGE);
    expect(await messageFor(() => new Response(null, { status: 401 }))).toBe("That key isn't accepted for this company.");
  });

  test("a bare 404 (a proxy before the node) says the same; a refused company's 404 says what it is", async () => {
    expect(await messageFor(() => new Response(null, { status: 404 }))).toBe(OLD_NODE_MESSAGE);
    expect(await messageFor(() => refusal(404, "NO_SUCH_LEDGER", "no such ledger"))).toBe("This node has no company with that ID.");
  });

  test("the other failures get the app's usual messages", async () => {
    expect(await messageFor(() => refusal(429, "RATE_LIMITED", "slow down"))).toStartWith("Too many requests to the node");
    expect(await messageFor(() => refusal(504, "REQUEST_TIMEOUT", "too long"))).toBe(READ_TIMEOUT_MESSAGE);
    expect(await messageFor(() => refusal(503, "LEDGER_NOT_SERVED", "not served"))).toBe(COMPANY_NOT_SERVED_MESSAGE);
    expect(await messageFor(() => refusal(503, "LEDGER_BUSY", "this ledger is busy; try again shortly"))).toBe("this ledger is busy; try again shortly");
    expect(await messageFor(() => new Response("oops", { status: 500 }))).toStartWith("the node didn't answer as a gl-node does");
    expect(await messageFor(() => Promise.reject(new TypeError("Failed to fetch")))).toStartWith("Can't reach the node");
  });

  test("a connection lost halfway through the file is a failure, not a short file", async () => {
    const cut = () => new Response(new ReadableStream({ pull: (controller) => controller.error(new TypeError("network error")) }));
    expect(await messageFor(cut)).toStartWith("Can't reach the node");
  });

  test("a cancelled request rejects with the signal's reason", async () => {
    const controller = new AbortController();
    const reason = new Error("left the page");
    const cancelled = fetchBooksFile(company, controller.signal, answering(() => {
      controller.abort(reason);
      throw reason;
    }));
    expect(await cancelled.catch((error: unknown) => error)).toBe(reason);
  });
});
