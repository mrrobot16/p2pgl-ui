import { describe, expect, test } from "bun:test";

import { NO_NAMES } from "@/lib/accounts/account-display";
import { BANK_NOT_CONNECTED, type Deletion } from "@/lib/transactions/delete-entry";
import { bankEntriesAmong, deleteSeveral, severalQuestion, severalResult, type TickedEntry } from "@/lib/transactions/delete-several";

const deleted = (txid: string, bankOutcome: Deletion["bankOutcome"] = null): Deletion => ({ txid, ok: true, code: null, message: null, currentTxid: null, bankOutcome, assertionAccount: null, assertionDate: null });
const refused = (txid: string, code: string, extra: Partial<Deletion> = {}): Deletion => ({ ...deleted(txid), ok: false, code, message: `gl-node says ${code}`, ...extra });
const ticked = (txid: string, date: string): TickedEntry => ({ txid, date, label: txid });

describe("deleting several", () => {
  test("the question counts them; one alone is asked as in its window", () => {
    expect(severalQuestion(12)).toEqual({ title: "Delete 12 transactions?", message: "They leave your books and reports. Their history is kept." });
    expect(severalQuestion(1).title).toBe("Delete this transaction?");
  });

  test("all deleted: how many; one alone says where it went", () => {
    expect(severalResult("delete", [deleted("a"), deleted("b", "IN_INBOX")], NO_NAMES)).toEqual({ title: "2 transactions deleted", description: undefined, refusals: [] });
    expect(severalResult("delete", [deleted("a", "EXCLUDED")], NO_NAMES).title).toBe("Transaction deleted and excluded.");
    expect(severalResult("delete", [deleted("a")], NO_NAMES).title).toBe("Transaction deleted");
  });

  test("some refused: both counts, then why for each", () => {
    const result = severalResult("delete", [deleted("a"), refused("b", "NOT_CURRENT", { currentTxid: "newer" }), refused("c", "NOT_CURRENT"), refused("d", "BREAKS_BALANCE_ASSERTION", { assertionAccount: "Assets:Bank", assertionDate: "2026-02-01" })], NO_NAMES);
    expect(result.title).toBe("1 deleted, 3 not deleted");
    expect(result.refusals.map((refusal) => [refusal.txid, refusal.text])).toEqual([
      ["b", "Someone changed this transaction."],
      ["c", "Someone deleted this transaction."],
      ["d", "This would break a balance check on Assets › Bank dated 02/01/2026."]
    ]);
    expect(severalResult("delete", [refused("a", "NOT_CURRENT"), refused("b", "NOT_CURRENT")], NO_NAMES).title).toBe("2 not deleted");
  });

  test("Undo says they moved back, and where any that didn't went", () => {
    expect(severalResult("undo", [deleted("a", "IN_INBOX")], NO_NAMES).title).toBe("Transaction moved back to Pending");
    expect(severalResult("undo", [deleted("a", "IN_INBOX"), deleted("b", "IN_INBOX")], NO_NAMES)).toEqual({ title: "2 transactions moved back to Pending", description: undefined, refusals: [] });
    expect(severalResult("undo", [deleted("a", "REMOVED_BY_BANK")], NO_NAMES).title).toBe("Transaction deleted. Your bank has removed it, so it isn't in Pending.");
    expect(severalResult("undo", [deleted("a", "IN_INBOX"), deleted("b", "REMOVED_BY_BANK")], NO_NAMES)).toMatchObject({ title: "1 transaction moved back to Pending", description: "Your bank has removed 1, so it isn't in Pending." });
    expect(severalResult("undo", [deleted("a", "WAITING_FOR_BANK_SERVER"), deleted("b", "WAITING_FOR_BANK_SERVER")], NO_NAMES)).toMatchObject({ title: "2 transactions deleted", description: "2 will be back in Pending once your bank's server syncs." });
  });

  test("Undo refused: how many moved back, and that only Exclude it can work", () => {
    const result = severalResult("undo", [deleted("a", "IN_INBOX"), refused("b", "BANK_NOT_CONNECTED")], NO_NAMES);
    expect(result.title).toBe("1 moved back to Pending, 1 not moved back");
    expect(result.refusals).toEqual([{ txid: "b", text: BANK_NOT_CONNECTED, bankNotConnected: true }]);
    expect(severalResult("undo", [refused("a", "BANK_NOT_CONNECTED"), refused("b", "BANK_NOT_CONNECTED")], NO_NAMES).title).toBe("2 not moved back");
  });

  test("100 a call, in order; a call that fails keeps what was answered before it", async () => {
    const calls: number[] = [];
    const items = Array.from({ length: 250 }, (unused, index) => ({ txid: `${index}`, excludeFromInbox: false }));
    const answer = (variables: Record<string, unknown>) => {
      const sent = variables.items as typeof items;
      calls.push(sent.length);
      return { deleteTransactions: sent.map((item) => deleted(item.txid)) };
    };
    const whole = await deleteSeveral(async (_operation, variables) => answer(variables), items);
    expect(calls).toEqual([100, 100, 50]);
    expect(whole.error).toBeNull();
    expect(whole.deletions.map((deletion) => deletion.txid)).toEqual(items.map((item) => item.txid));

    const lost = new Error("connection lost");
    calls.length = 0;
    const part = await deleteSeveral(async (_operation, variables) => {
      if (calls.length === 1) throw lost;
      return answer(variables);
    }, items);
    expect(part.deletions).toHaveLength(100);
    expect(part.error).toBe(lost);
  });

  test("the ticked ones from the bank are found among the feed's entries of their dates, with those it withdrew", async () => {
    const asked: Record<string, unknown>[] = [];
    const found = await bankEntriesAmong(
      async (_operation, variables) => {
        asked.push(variables);
        return {
          journalPage: {
            total: 3,
            entries: [
              { txid: "a", bankChange: null },
              { txid: "other", bankChange: null },
              { txid: "c", bankChange: { kind: "REMOVED" } }
            ]
          }
        };
      },
      [ticked("a", "2026-03-05"), ticked("b", "2026-01-02"), ticked("c", "2026-02-01")]
    );
    expect(asked).toEqual([{ from: "2026-01-02", to: "2026-03-05", limit: 10_000, offset: 0 }]);
    expect([...found]).toEqual([
      ["a", { withdrawn: false }],
      ["c", { withdrawn: true }]
    ]);
  });
});
