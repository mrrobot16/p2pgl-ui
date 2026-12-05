import { describe, expect, test } from "bun:test";

import { bookingRefusal, inboxCategories, rowCategories } from "@/lib/banking/inbox-categories";
import { lateAccounts, openEarlierQuestion, openingFrom } from "@/lib/banking/open-earlier";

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

describe("opening accounts earlier (gl-node 0.8.0)", () => {
  const coding = inboxCategories(accounts).find((category) => category.value === "Income:Coding-Services") ?? null;
  const checking = { name: "Assets:Bank:Checking", openedOn: "2026-03-01" };

  test("an account that opens after the row's date can be chosen when the key may open it earlier, still with Opens", () => {
    const [, later] = rowCategories(inboxCategories(accounts), "2026-09-07", true);
    expect(later).toEqual({ value: "Income:Coding-Services", label: "Coding-Services", rightLabel: "Opens 12/02/2026", disabled: false });
  });

  test("the accounts that open too late: the category, then the bank side by its last part; none when both are open", () => {
    expect(lateAccounts("2026-01-03", coding, checking)).toEqual([
      { name: "Income:Coding-Services", label: "Coding-Services", openedOn: "2026-12-02" },
      { name: "Assets:Bank:Checking", label: "Checking", openedOn: "2026-03-01" }
    ]);
    expect(lateAccounts("2026-09-07", coding, checking).map((account) => account.name)).toEqual(["Income:Coding-Services"]);
    expect(lateAccounts("2026-12-02", coding, checking)).toEqual([]);
    expect(lateAccounts("2026-01-03", null, checking).map((account) => account.label)).toEqual(["Checking"]);
  });

  test("they open from the oldest row on For review, or the transaction's day if older", () => {
    expect(openingFrom("2026-09-07", ["2026-02-10", "2026-01-03", "2026-11-30"])).toBe("2026-01-03");
    expect(openingFrom("2025-12-31", ["2026-01-03"])).toBe("2025-12-31");
    expect(openingFrom("2026-09-07", [])).toBe("2026-09-07");
  });

  test("the dialog: one account by name; two as 'these accounts', the second after it too", () => {
    expect(openEarlierQuestion(lateAccounts("2026-09-07", coding, null), "2026-09-07", "2026-01-03")).toEqual({
      title: "Open Coding-Services earlier?",
      message: "Coding-Services opens on 12/02/2026, after this transaction (09/07/2026).",
      confirmLabel: "Open from 01/03/2026"
    });
    expect(openEarlierQuestion(lateAccounts("2026-01-03", coding, checking), "2026-01-03", "2026-01-03")).toEqual({
      title: "Open these accounts earlier?",
      message: "Coding-Services opens on 12/02/2026, after this transaction (01/03/2026). Checking opens on 03/01/2026, after it too.",
      confirmLabel: "Open from 01/03/2026"
    });
    expect(openEarlierQuestion(lateAccounts("2026-01-03", null, checking), "2026-01-03", "2026-01-03").title).toBe("Open Checking earlier?");
  });
});
