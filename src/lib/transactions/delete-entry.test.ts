import { describe, expect, test } from "bun:test";

import { NO_NAMES } from "@/lib/accounts/account-display";
import { BANK_NOT_CONNECTED, deletedMessage, deleteEntry, deleteRefusal, type Deletion } from "@/lib/transactions/delete-entry";

function refused(code: string, extra: Partial<Deletion> = {}): Deletion {
  return { txid: "t", ok: false, code, message: `gl-node says ${code}`, currentTxid: null, bankOutcome: null, assertionAccount: null, assertionDate: null, ...extra };
}

describe("deleting a transaction", () => {
  test("the toast says where an entry from the bank went", () => {
    expect(deletedMessage(null)).toBe("Transaction deleted");
    expect(deletedMessage("IN_INBOX")).toBe("Transaction deleted. It's back in Pending.");
    expect(deletedMessage("EXCLUDED")).toBe("Transaction deleted and excluded.");
    expect(deletedMessage("REMOVED_BY_BANK")).toBe("Transaction deleted. Your bank has removed it, so it isn't in Pending.");
    expect(deletedMessage("WAITING_FOR_BANK_SERVER")).toBe("Transaction deleted. It will be back in Pending once your bank's server syncs.");
  });

  test("changed meanwhile offers the latest; deleted meanwhile says so", () => {
    expect(deleteRefusal(refused("NOT_CURRENT", { currentTxid: "newer" }), NO_NAMES)).toEqual({ text: "Someone changed this transaction while you were editing it.", showLatest: true, deleted: false, bankNotConnected: false });
    expect(deleteRefusal(refused("NOT_CURRENT"), NO_NAMES)).toEqual({ text: "Someone deleted this transaction.", showLatest: false, deleted: true, bankNotConnected: false });
  });

  test("a balance check names its account as shown and its date; without them, gl-node's words", () => {
    const names = new Map([["Assets:Petty-Cash", "Petty Cash"]]);
    expect(deleteRefusal(refused("BREAKS_BALANCE_ASSERTION", { assertionAccount: "Assets:Petty-Cash", assertionDate: "2026-06-30" }), names).text).toBe("This would break a balance check on Assets › Petty Cash dated 06/30/2026.");
    expect(deleteRefusal(refused("BREAKS_BALANCE_ASSERTION"), NO_NAMES).text).toBe("gl-node says BREAKS_BALANCE_ASSERTION");
  });

  test("a bank that isn't connected leaves only Exclude it; anything else in gl-node's words", () => {
    expect(deleteRefusal(refused("BANK_NOT_CONNECTED"), NO_NAMES)).toMatchObject({ text: BANK_NOT_CONNECTED, bankNotConnected: true });
    expect(deleteRefusal(refused("NOT_EDITABLE"), NO_NAMES).text).toBe("gl-node says NOT_EDITABLE");
    expect(deleteRefusal(refused("RESOURCE_LIMIT_EXCEEDED", { message: null }), NO_NAMES).text).toBe("RESOURCE_LIMIT_EXCEEDED");
  });

  test("one entry is sent, its current version, with the bank's choice", async () => {
    const sent: unknown[] = [];
    const deletion = await deleteEntry(
      async (operation, variables) => {
        sent.push(variables);
        expect(operation).toContain("deleteTransactions");
        return { deleteTransactions: [{ ...refused("x"), ok: true, code: null, bankOutcome: "EXCLUDED" }] };
      },
      "abc",
      true
    );
    expect(sent).toEqual([{ items: [{ txid: "abc", excludeFromInbox: true }] }]);
    expect(deletion.bankOutcome).toBe("EXCLUDED");
  });
});
