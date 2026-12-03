import { describe, expect, test } from "bun:test";

import { bookingRefusal, inboxCategories, rowCategories } from "@/lib/banking/inbox-categories";

const accounts = [
  { name: "Income:Coding-Services", openedOn: "2026-12-02", closedOn: null },
  { name: "Expenses:Office", openedOn: "1970-01-01", closedOn: null },
  { name: "Expenses:Old", openedOn: "2020-01-01", closedOn: "2025-01-01" },
  { name: "Assets:Bank:Checking", openedOn: "2026-01-01", closedOn: null }
];

describe("what a waiting transaction can be booked to", () => {
  test("the open Income and Expenses accounts, by name, with the day each opens", () => {
    expect(inboxCategories(accounts)).toEqual([
      { value: "Expenses:Office", label: "Office", rightLabel: "Expenses", openedOn: "1970-01-01" },
      { value: "Income:Coding-Services", label: "Coding-Services", rightLabel: "Income", openedOn: "2026-12-02" }
    ]);
  });

  test("an account that opens after the row's date is greyed, Opens and its day on the right; on that day it can be chosen", () => {
    const categories = inboxCategories(accounts);
    expect(rowCategories(categories, "2026-09-07").map((option) => [option.value, option.rightLabel, option.disabled])).toEqual([
      ["Expenses:Office", "Expenses", false],
      ["Income:Coding-Services", "Opens 12/02/2026", true]
    ]);
    expect(rowCategories(categories, "2026-12-02").map((option) => option.disabled)).toEqual([false, false]);
  });
});

describe("a refused booking's words", () => {
  const categories = inboxCategories(accounts);

  test("an account that opens after the transaction says when, in place of gl-node's validation message", () => {
    const booking = { code: "ACCOUNT_NOT_OPEN", message: "Validation: Account Income:Coding-Services not open at 2026-09-07" };
    expect(bookingRefusal(booking, "2026-09-07", "Income:Coding-Services", categories)).toBe("Coding-Services opens on 12/02/2026, after this transaction (09/07/2026).");
  });

  test("any other refusal keeps gl-node's words, else its code", () => {
    expect(bookingRefusal({ code: "ACCOUNT_NOT_OPEN", message: "Validation: Account Income:Gone not open at 2026-09-07" }, "2026-09-07", "Income:Gone", categories)).toBe("Validation: Account Income:Gone not open at 2026-09-07");
    expect(bookingRefusal({ code: "ALREADY_BOOKED", message: null }, "2026-09-07", "Expenses:Office", categories)).toBe("ALREADY_BOOKED");
  });
});
