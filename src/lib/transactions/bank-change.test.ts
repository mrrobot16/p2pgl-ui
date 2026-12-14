import { describe, expect, test } from "bun:test";

import { bankChangeBadge, bankChangedText, bankChangeNote, bankLineAmount, type BankChange } from "@/lib/transactions/bank-change";

const changed: BankChange = { kind: "CHANGED", date: "2026-12-03", amount: { number: "-45.10", currency: "USD" } };
const removed: BankChange = { kind: "REMOVED", date: null, amount: null };

describe("when the bank changes a posted transaction", () => {
  test("the window says what the bank has now and what was posted", () => {
    expect(bankChangeNote(changed, { date: "2026-12-02", amount: { number: "-45.00", currency: "USD" } })).toBe("Your bank changed this transaction: now 12/03/2026, -$45.10. It was posted as 12/02/2026, -$45.00.");
    expect(bankChangeNote(changed, { date: "2026-12-02", amount: null })).toBe("Your bank changed this transaction: now 12/03/2026, -$45.10. It was posted as 12/02/2026.");
  });

  test("a withdrawn one is still in the books", () => {
    expect(bankChangeNote(removed, { date: "2026-12-02", amount: { number: "-45.00", currency: "USD" } })).toBe("Your bank withdrew this transaction. It's still in your books.");
  });

  test("the badges and their tooltips", () => {
    expect(bankChangeBadge(changed)).toEqual({ label: "Changed by bank", tooltip: "Your bank now has 12/03/2026, -$45.10." });
    expect(bankChangeBadge({ ...changed, date: null })).toEqual({ label: "Changed by bank", tooltip: "Your bank now has -$45.10." });
    expect(bankChangeBadge(removed)).toEqual({ label: "Removed by bank", tooltip: "Your bank withdrew it." });
  });

  test("the bank's line is the one gl-node marks", () => {
    const bank = { bankLine: true, amount: { number: "-45.00", currency: "USD" } };
    const category = { bankLine: false, amount: { number: "45.00", currency: "USD" } };
    expect(bankLineAmount([category, bank])).toEqual(bank.amount);
    expect(bankLineAmount([category])).toBeNull();
  });

  test("the header's count, hidden at 0", () => {
    expect(bankChangedText(3)).toBe("3 changed by your bank");
    expect(bankChangedText(1)).toBe("1 changed by your bank");
    expect(bankChangedText(0)).toBeNull();
  });
});
