import { describe, expect, test } from "bun:test";

import { bookingRefusal, inboxCategories } from "@/lib/banking/inbox-categories";
import { lateAccounts, openEarlierQuestion, openingFrom } from "@/lib/banking/open-earlier";
import { rowCategories } from "@/lib/banking/row-categories";

// The type the app recorded (`ui-type`); Office was made outside the app and has none.
const typed = (type: string) => [{ key: "ui-type", value: type }];
const accounts = [
  { name: "Income:Coding-Services", openedOn: "2026-12-02", closedOn: null, metadata: typed("income") },
  { name: "Expenses:Office", openedOn: "1970-01-01", closedOn: null },
  { name: "Expenses:Old", openedOn: "2020-01-01", closedOn: "2025-01-01" },
  { name: "Assets:Bank:Checking", openedOn: "2026-01-01", closedOn: null, metadata: typed("bank") },
  { name: "Assets:Bank:Savings", openedOn: "2026-01-01", closedOn: null, metadata: typed("bank") },
  { name: "Liabilities:Loan", openedOn: "2026-01-01", closedOn: null, metadata: typed("long-term-liability") },
  { name: "Equity:Shareholder-contribution2", openedOn: "2026-12-06", closedOn: null, metadata: typed("equity") }
];
// The bank account the rows are of imports to Checking: never its own category.
const BANK_SIDE = "Assets:Bank:Checking";

describe("what a waiting transaction can be booked to", () => {
  test("every open account but the bank account's own, Income and Expenses first, then Assets, Liabilities and Equity, by name within each", () => {
    expect(inboxCategories(accounts, BANK_SIDE)).toEqual([
      { value: "Income:Coding-Services", label: "Coding Services", rightLabel: "Income", typeKey: "income", openedOn: "2026-12-02" },
      { value: "Expenses:Office", label: "Office", rightLabel: "Expenses", typeKey: null, openedOn: "1970-01-01" },
      { value: "Assets:Bank:Savings", label: "Bank › Savings", rightLabel: "Assets", typeKey: "bank", openedOn: "2026-01-01" },
      { value: "Liabilities:Loan", label: "Loan", rightLabel: "Liabilities", typeKey: "long-term-liability", openedOn: "2026-01-01" },
      { value: "Equity:Shareholder-contribution2", label: "Shareholder contribution2", rightLabel: "Equity", typeKey: "equity", openedOn: "2026-12-06" }
    ]);
  });

  test("an account shows its name as typed, with its parents' path, and sorts by it", () => {
    const named = [
      { name: "Expenses:Office", openedOn: "1970-01-01", closedOn: null, metadata: [{ key: "ui-name", value: "Office & Supplies" }] },
      { name: "Expenses:Office:Rent-Main", openedOn: "1970-01-01", closedOn: null, metadata: [{ key: "ui-name", value: "Main Rent" }] },
      { name: "Expenses:Ads", openedOn: "1970-01-01", closedOn: null }
    ];
    expect(inboxCategories(named).map((category) => category.label)).toEqual(["Ads", "Office & Supplies", "Office & Supplies › Main Rent"]);
  });

  test("each account's type on the right, as the chart names it, or its root when none is recorded", () => {
    expect(rowCategories(inboxCategories(accounts, BANK_SIDE), "2026-12-06").map((option) => [option.label, option.rightLabel])).toEqual([
      ["Coding Services", "Income"],
      ["Office", "Expenses"],
      ["Bank › Savings", "Bank"],
      ["Loan", "Long Term Liabilities"],
      ["Shareholder contribution2", "Equity"]
    ]);
  });

  test("for a key that may not open accounts earlier, one that opens after the row is greyed, its tooltip saying when it opens", () => {
    const categories = inboxCategories(accounts, BANK_SIDE);
    expect(rowCategories(categories, "2026-09-07").map((option) => [option.value, option.rightLabel, option.disabled, option.hint])).toEqual([
      ["Income:Coding-Services", "Income", true, "Opens 12/02/2026"],
      ["Expenses:Office", "Expenses", false, undefined],
      ["Assets:Bank:Savings", "Bank", false, undefined],
      ["Liabilities:Loan", "Long Term Liabilities", false, undefined],
      ["Equity:Shareholder-contribution2", "Equity", true, "Opens 12/06/2026"]
    ]);
    expect(rowCategories(categories, "2026-12-06").map((option) => option.disabled)).toEqual([false, false, false, false, false]);
  });
});

describe("a refused booking's words", () => {
  const categories = inboxCategories(accounts, BANK_SIDE);

  test("an account that opens after the transaction says when, in place of gl-node's validation message", () => {
    const booking = { code: "ACCOUNT_NOT_OPEN", message: "Validation: Account Income:Coding-Services not open at 2026-09-07" };
    expect(bookingRefusal(booking, "2026-09-07", "Income:Coding-Services", categories)).toBe("Coding Services opens on 12/02/2026, after this transaction (09/07/2026).");
  });

  test("an account of any type says so too, and so does the bank account's own when it opens late", () => {
    const booking = { code: "ACCOUNT_NOT_OPEN", message: "Validation: Account Equity:Shareholder-contribution2 not open at 2026-09-07" };
    expect(bookingRefusal(booking, "2026-09-07", "Equity:Shareholder-contribution2", categories)).toBe("Shareholder contribution2 opens on 12/06/2026, after this transaction (09/07/2026).");
    const bankLate = { code: "ACCOUNT_NOT_OPEN", message: "Validation: Account Assets:Bank:Checking not open at 2025-12-30" };
    expect(bookingRefusal(bankLate, "2025-12-30", "Expenses:Office", categories, { name: BANK_SIDE, openedOn: "2026-01-01", label: "Checking" })).toBe("Checking opens on 01/01/2026, after this transaction (12/30/2025).");
  });

  test("any other refusal keeps gl-node's words, else its code", () => {
    expect(bookingRefusal({ code: "ACCOUNT_NOT_OPEN", message: "Validation: Account Income:Gone not open at 2026-09-07" }, "2026-09-07", "Income:Gone", categories)).toBe("Validation: Account Income:Gone not open at 2026-09-07");
    expect(bookingRefusal({ code: "ALREADY_BOOKED", message: null }, "2026-09-07", "Expenses:Office", categories)).toBe("ALREADY_BOOKED");
  });
});

describe("opening accounts earlier (gl-node 0.8.0)", () => {
  const coding = inboxCategories(accounts).find((category) => category.value === "Income:Coding-Services") ?? null;
  const checking = { name: "Assets:Bank:Checking", openedOn: "2026-03-01", label: "Checking" };

  test("an account that opens after the row's date can be chosen like any other when the key may open it earlier", () => {
    const later = rowCategories(inboxCategories(accounts, BANK_SIDE), "2026-09-07", true).find((option) => option.value === "Income:Coding-Services");
    expect(later).toEqual({ value: "Income:Coding-Services", label: "Coding Services", rightLabel: "Income", disabled: false, keywords: ["Income:Coding-Services"] });
  });

  test("the accounts that open too late: the category, then the bank side by its last part; none when both are open", () => {
    expect(lateAccounts("2026-01-03", coding, checking)).toEqual([
      { name: "Income:Coding-Services", label: "Coding Services", openedOn: "2026-12-02" },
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
      title: "Open Coding Services earlier?",
      message: "Coding Services opens on 12/02/2026, after this transaction (09/07/2026).",
      confirmLabel: "Open from 01/03/2026"
    });
    expect(openEarlierQuestion(lateAccounts("2026-01-03", coding, checking), "2026-01-03", "2026-01-03")).toEqual({
      title: "Open these accounts earlier?",
      message: "Coding Services opens on 12/02/2026, after this transaction (01/03/2026). Checking opens on 03/01/2026, after it too.",
      confirmLabel: "Open from 01/03/2026"
    });
    expect(openEarlierQuestion(lateAccounts("2026-01-03", null, checking), "2026-01-03", "2026-01-03").title).toBe("Open Checking earlier?");
  });
});
