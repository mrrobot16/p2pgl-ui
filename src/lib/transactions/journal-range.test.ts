import { describe, expect, test } from "bun:test";

import type { LedgerRequest } from "@/lib/gl-node/use-ledger-query";
import { LIST_PAGE_SIZE, loadJournalRange, loadListPage } from "@/lib/transactions/journal-range";

/** A stand-in gl-node holding `count` entries in the range; answers each aliased page from its variables. */
function fakeNode(count: number) {
  const sent: LedgerRequest[] = [];
  const send = async (requests: LedgerRequest[]) => {
    sent.push(...requests);
    return requests.map((request) => {
      const answer: Record<string, unknown> = {};
      for (let index = 0; `offset${index}` in request.variables; index += 1) {
        const offset = request.variables[`offset${index}`] as number;
        const length = Math.max(0, Math.min(LIST_PAGE_SIZE, count - offset));
        answer[`field${index}`] = Array.from({ length }, (unused, position) => ({ txid: String(offset + position) }));
      }
      return answer;
    });
  };
  return { send, sent };
}

describe("loadListPage", () => {
  test("one page of the range, newest first, from its offset, with gl-node's total", async () => {
    const sent: LedgerRequest[] = [];
    const send = async (requests: LedgerRequest[]) => {
      sent.push(...requests);
      return [{ journalPage: { total: 10_000, entries: [{ txid: "newest" }] }, accounts: [{ name: "Assets:Main:Petty-Cash", metadata: [{ key: "ui-name", value: "Petty Cash" }] }] }];
    };
    const page = await loadListPage(send, { range: { from: "0001-01-01", to: "9999-12-31", bankChanged: false }, offset: 9900 }, 100);
    expect(page.total).toBe(10_000);
    expect(page.names.get("Assets:Main:Petty-Cash")).toBe("Petty Cash");
    expect(sent).toHaveLength(1);
    expect(sent[0].operation).toContain("query TransactionsPage");
    expect(sent[0].operation).toContain("newestFirst: true");
    expect(sent[0].variables).toEqual({ from: "0001-01-01", to: "9999-12-31", bankChanged: false, limit: 100, offset: 9900 });
  });
});

describe("loadJournalRange", () => {
  test("one request for a range that fits a page", async () => {
    const node = fakeNode(12);
    expect(await loadJournalRange(node.send, { from: "2026-01-01", to: "2026-12-31", bankChanged: false })).toHaveLength(12);
    expect(node.sent).toHaveLength(1);
    // Newest first, in the order every node shares (gl-node 0.7.0): nothing is turned round in the browser.
    expect(node.sent[0].variables).toEqual({ from0: "2026-01-01", to0: "2026-12-31", bankChanged0: false, newestFirst0: true, limit0: LIST_PAGE_SIZE, offset0: 0 });
  });

  test("a full page asks for the next, until one comes back short; every entry once, in order", async () => {
    const node = fakeNode(LIST_PAGE_SIZE * 2 + 7);
    const entries = await loadJournalRange(node.send, { from: "0001-01-01", to: "9999-12-31", bankChanged: false });
    expect(entries).toHaveLength(LIST_PAGE_SIZE * 2 + 7);
    expect(entries.at(-1)?.txid).toBe(String(LIST_PAGE_SIZE * 2 + 6));
    expect(node.sent.map((request) => request.variables.offset0)).toEqual([0, LIST_PAGE_SIZE, LIST_PAGE_SIZE * 2]);
    expect(node.sent.every((request) => request.operation.match(/journal\(/g)?.length === 1)).toBe(true);
  });

  test("Changed by bank asks gl-node for those entries only", async () => {
    const node = fakeNode(2);
    await loadJournalRange(node.send, { from: "2026-01-01", to: "2026-12-31", bankChanged: true });
    expect(node.sent[0].operation).toContain("bankChanged: $bankChanged0");
    expect(node.sent[0].variables.bankChanged0).toBe(true);
  });

  test("a range that ends exactly on a page asks once more and stops at the empty page", async () => {
    const node = fakeNode(LIST_PAGE_SIZE);
    expect(await loadJournalRange(node.send, { from: "2026-01-01", to: "2026-12-31", bankChanged: false })).toHaveLength(LIST_PAGE_SIZE);
    expect(node.sent).toHaveLength(2);
  });
});
