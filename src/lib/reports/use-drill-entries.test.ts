import { describe, expect, test } from "bun:test";

import type { LedgerRequest } from "@/lib/gl-node/use-ledger-query";
import { JOURNAL_PAGE_SIZE, LINE_KEYS_PAGE_SIZE } from "@/lib/reports/drill-down";
import { loadJournalPages } from "@/lib/reports/use-drill-entries";

function entry(txid: string) {
  return { txid, date: "2026-01-01", payee: null, narration: null, postings: [] };
}

/** A stand-in gl-node: each account has `counts[account]` entries; answers each aliased journal page from its variables. */
function fakeNode(counts: Record<string, number>) {
  const sent: LedgerRequest[] = [];
  const send = async (requests: LedgerRequest[]) => {
    sent.push(...requests);
    return requests.map((request) => {
      const answer: Record<string, unknown> = {};
      for (let index = 0; `account${index}` in request.variables; index += 1) {
        const account = request.variables[`account${index}`] as string;
        const offset = request.variables[`offset${index}`] as number;
        const limit = request.variables[`limit${index}`] as number;
        const length = Math.max(0, Math.min(limit, counts[account] - offset));
        answer[`field${index}`] = Array.from({ length }, (unused, position) => entry(`${account}-${offset + position}`));
      }
      return answer;
    });
  };
  return { send, sent };
}

describe("loadJournalPages", () => {
  test("first pages of seven accounts to a request; a full page is asked again from where it ended", async () => {
    const counts: Record<string, number> = { "Assets:Bank": JOURNAL_PAGE_SIZE + 3 };
    for (let index = 0; index < 8; index += 1) counts[`Expenses:Account${index}`] = index;
    const node = fakeNode(counts);
    const pages = await loadJournalPages(node.send, Object.keys(counts), { from: null, to: "2026-12-31" });

    expect(pages.get("Assets:Bank")).toHaveLength(JOURNAL_PAGE_SIZE + 3);
    expect(pages.get("Assets:Bank")?.at(-1)?.txid).toBe(`Assets:Bank-${JOURNAL_PAGE_SIZE + 2}`);
    expect(pages.get("Expenses:Account7")).toHaveLength(7);
    // Nine accounts: two requests for the first pages, then one for the bank's second.
    expect(node.sent).toHaveLength(3);
    expect(node.sent[2].variables).toEqual({ account0: "Assets:Bank", from0: null, to0: "2026-12-31", limit0: JOURNAL_PAGE_SIZE, offset0: JOURNAL_PAGE_SIZE });
  });

  test("with the lines' own keys: the other fragment, in its smaller pages", async () => {
    const node = fakeNode({ "Expenses:Labor": LINE_KEYS_PAGE_SIZE + 1 });
    const pages = await loadJournalPages(node.send, ["Expenses:Labor"], { from: "2026-01-01", to: "2026-12-31" }, true);
    expect(pages.get("Expenses:Labor")).toHaveLength(LINE_KEYS_PAGE_SIZE + 1);
    expect(node.sent).toHaveLength(2);
    expect(node.sent[0].operation).toContain("query ProjectDrillDownEntries(");
    expect(node.sent[0].operation).toContain("...JournalEntryWithLineKeys");
    expect(node.sent[1].variables).toEqual({ account0: "Expenses:Labor", from0: "2026-01-01", to0: "2026-12-31", limit0: LINE_KEYS_PAGE_SIZE, offset0: LINE_KEYS_PAGE_SIZE });
    // A page of the journal at a report's price (gl-node's journal_complexity): rows / 100 × (1 + the fragment's 15 fields).
    expect((LINE_KEYS_PAGE_SIZE / 100) * (1 + 15)).toBeLessThanOrEqual(512);
  });

  test("no accounts, no requests", async () => {
    const node = fakeNode({});
    expect((await loadJournalPages(node.send, [], { from: "2026-01-01", to: "2026-01-31" })).size).toBe(0);
    expect(node.sent).toHaveLength(0);
  });
});
