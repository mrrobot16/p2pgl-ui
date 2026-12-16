import { describe, expect, test } from "bun:test";

import { reversalForm, reversibility } from "@/lib/transactions/reverse-entry";
import type { TransactionEntry } from "@/lib/transactions/transaction-rows";

const JOURNAL = [{ key: "ui-type", value: "journal" }];

function entry(postings: [string, string, string?][], extra: Partial<TransactionEntry> = {}): TransactionEntry {
  return {
    txid: "a".repeat(64),
    date: "2026-12-31",
    flag: "*",
    payee: null,
    narration: "Accrued wages",
    tags: [],
    links: [],
    enteredBy: null,
    metadata: [...JOURNAL, { key: "ui-ref", value: "7" }],
    postings: postings.map(([account, number, currency = "USD"]) => ({ account, amount: { number, currency }, cost: null, price: null, metadata: [] })),
    ...extra
  };
}

const wages = entry([
  ["Expenses:Wages", "500.00"],
  ["Liabilities:Wages", "-500.00"]
]);

describe("which entries offer Reverse", () => {
  test("a journal entry in one currency", () => {
    expect(reversibility(wages)).toBe("reversible");
  });

  test("not another type, nor an entry without one", () => {
    expect(reversibility({ ...wages, metadata: [{ key: "ui-type", value: "check" }] })).toBe("not-journal");
    expect(reversibility({ ...wages, metadata: [] })).toBe("not-journal");
  });

  test("not one in several currencies, or with a cost or price: the form can't hold it yet", () => {
    expect(reversibility(entry([["Assets:Euro", "10.00", "EUR"], ["Assets:Bank", "-11.00"]]))).toBe("does-not-fit");
    const shares = entry([["Assets:Shares", "10"], ["Assets:Bank", "-1500.00"]]);
    expect(reversibility({ ...shares, postings: [{ ...shares.postings[0], cost: { number: "150.00", currency: "USD" } }, shares.postings[1]] })).toBe("does-not-fit");
  });
});

describe("the form Reverse fills in", () => {
  test("the first of the next month, number 7-R, the same currency, and every debit and credit swapped", () => {
    const form = reversalForm(wages);
    expect([form.date, form.reference, form.currency, form.memo, form.leftOut, form.reversedDate]).toEqual(["2027-01-01", "7-R", "USD", 'Reversal of "Accrued wages" of 2026-12-31', false, "2026-12-31"]);
    expect(form.lines.slice(0, 2).map(({ account, debit, credit }) => [account, debit, credit])).toEqual([
      ["Expenses:Wages", "", "500"],
      ["Liabilities:Wages", "500", ""]
    ]);
    // Blank lines after, up to the form's eight.
    expect(form.lines).toHaveLength(8);
    expect(new Set(form.lines.map((line) => line.key)).size).toBe(8);
  });

  test("no number without one, and the journal entry named without a description", () => {
    const form = reversalForm({ ...wages, narration: null, metadata: JOURNAL });
    expect([form.reference, form.memo]).toEqual(["", "Reversal of the journal entry of 2026-12-31"]);
  });

  test("each line stays in its project: its own, or the entry's", () => {
    const project = (identifier: string) => ({ key: "ui-dim-project", value: identifier });
    const form = reversalForm({ ...wages, metadata: [...wages.metadata, project("garage")], postings: [{ ...wages.postings[0], metadata: [project("kitchen-remodel")] }, wages.postings[1]] });
    expect(form.lines.slice(0, 3).map((line) => line.project)).toEqual(["kitchen-remodel", "garage", ""]);
    expect(form.leftOut).toBe(false);
  });

  test("a payee or a line's description can't be carried yet: the form says so", () => {
    expect(reversalForm({ ...wages, payee: "Staff" }).leftOut).toBe(true);
    expect(reversalForm({ ...wages, postings: [{ ...wages.postings[0], metadata: [{ key: "ui-memo", value: "December" }] }, wages.postings[1]] }).leftOut).toBe(true);
  });
});
