import { describe, expect, test } from "bun:test";

import type { InboxCategory } from "@/lib/banking/inbox-categories";
import { MOST_SPLIT_LINES, lateFromNode, lateSplitAccounts, lineWithAccount, splitAmount, splitLinesInput, splitReady, splitTotals, splitTyped, startingSplitLines, withAddedLine, withLastLineFilled, type SplitLine } from "@/lib/banking/split";

const usd = (number: string) => ({ number, currency: "USD" });

function lines(...typed: [account: string, amount: string, description?: string, project?: string][]): SplitLine[] {
  return typed.map(([account, amount, description = "", project = ""], index) => ({ key: String(index), account, amount, description, project }));
}

const category = (value: string, openedOn: string): InboxCategory => ({ value, label: value.split(":").slice(1).join(" › "), rightLabel: value.split(":")[0], typeKey: null, openedOn });

describe("a typed amount", () => {
  test("takes a minus, a $ and commas; anything else is no amount", () => {
    expect(splitAmount("1,250.50")?.toFixed()).toBe("1250.5");
    expect(splitAmount("-$3")?.toFixed()).toBe("-3");
    expect(splitAmount(".5")?.toFixed()).toBe("0.5");
    for (const text of ["", "-", "abc", "1.2.3", "1e5", "--3"]) expect(splitAmount(text)).toBeNull();
  });
});

describe("the sums", () => {
  test("add up exactly, against the bank's amount without its sign", () => {
    expect(splitTotals(lines(["", "0.10"], ["", "0.20"]), usd("-0.30"))).toEqual({ split: "0.3", original: "0.3", difference: "0" });
    expect(splitTotals(lines(["", "60"], ["", "oops"]), usd("-100.00"))).toEqual({ split: "60", original: "100", difference: "40" });
  });

  test("a minus line goes the other way: a 97 payout is 100 of sales and 3 of fees", () => {
    const payout = lines(["Income:Sales", "100"], ["Expenses:Fees", "-3"]);
    expect(splitReady(payout, usd("97.00"))).toBe(true);
    expect(splitLinesInput(payout, usd("97.00")).map((line) => line.amount)).toEqual(["100.00", "-3.00"]);
    expect(splitLinesInput(payout, usd("-97.00")).map((line) => line.amount)).toEqual(["-100.00", "3.00"]);
  });

  test("it's ready once every line has a category and an amount, and nothing is left", () => {
    expect(splitReady(lines(["A:B", "60"], ["A:C", "40"]), usd("-100"))).toBe(true);
    expect(splitReady(lines(["A:B", "60"], ["", "40"]), usd("-100"))).toBe(false);
    expect(splitReady(lines(["A:B", "60"], ["A:C", "39.99"]), usd("-100"))).toBe(false);
    expect(splitReady(lines(["A:B", "100"], ["A:C", "0"]), usd("-100"))).toBe(false);
    expect(splitReady(lines(["A:B", "100"]), usd("-100"))).toBe(false);
  });
});

describe("what's left", () => {
  test("starts a new line, and fills an empty last line when an amount is left", () => {
    expect(withAddedLine(lines(["", "60"], ["", "15.5"]), usd("-100")).at(-1)?.amount).toBe("24.50");
    expect(withAddedLine(lines(["", "60"], ["", "40"]), usd("-100")).at(-1)?.amount).toBe("");
    expect(withAddedLine(lines(["", "100"], ["", "0"]), usd("97")).at(-1)?.amount).toBe("-3.00");
    expect(withLastLineFilled(lines(["", "60"], ["", ""]), "0", usd("-100")).at(-1)?.amount).toBe("40.00");
  });

  test("never overwrites a typed last line, nor fills from an empty, unreadable or last one", () => {
    expect(withLastLineFilled(lines(["", "60"], ["", "10"]), "0", usd("-100")).at(-1)?.amount).toBe("10");
    expect(withLastLineFilled(lines(["", ""], ["", ""]), "0", usd("-100")).at(-1)?.amount).toBe("");
    expect(withLastLineFilled(lines(["", "x"], ["", ""]), "0", usd("-100")).at(-1)?.amount).toBe("");
    expect(withLastLineFilled(lines(["", "60"], ["", ""]), "1", usd("-100")).at(-1)?.amount).toBe("");
  });

  test("no line past gl-node's most", () => {
    const full = lines(...Array.from({ length: MOST_SPLIT_LINES }, (): [string, string] => ["A:B", "1"]));
    expect(withAddedLine(full, usd("-200"))).toHaveLength(MOST_SPLIT_LINES);
  });
});

test("a line's description goes with it, trimmed; a blank one isn't sent", () => {
  const [first, second] = splitLinesInput(lines(["A:B", "1", " Printer\tink "], ["A:C", "1", "  "]), usd("-2.00"));
  expect(first.metadata).toEqual([{ key: "ui-memo", value: "Printer ink" }]);
  expect(second.metadata).toEqual([]);
});

test("closing asks only once something was typed", () => {
  const started = startingSplitLines("Expenses:Office");
  expect(started.map((line) => line.account)).toEqual(["Expenses:Office", ""]);
  expect(splitTyped(started, "Expenses:Office")).toBe(false);
  expect(splitTyped([...started, ...startingSplitLines("").slice(1)], "Expenses:Office")).toBe(false);
  expect(splitTyped([started[0], { ...started[1], description: "ink" }], "Expenses:Office")).toBe(true);
  expect(splitTyped([{ ...started[0], account: "Expenses:Meals" }, started[1]], "Expenses:Office")).toBe(true);
});

describe("a line's project", () => {
  test("is sent on an income or expense line, after its description; never on another", () => {
    const split = lines(["Expenses:Materials", "60", "Tile", "kitchen-remodel"], ["Income:Refunds", "-10", "", "garage"], ["Assets:Savings", "50", "", "kitchen-remodel"]);
    expect(splitLinesInput(split, usd("-100.00")).map((line) => line.metadata)).toEqual([
      [{ key: "ui-memo", value: "Tile" }, { key: "ui-dim-project", value: "kitchen-remodel" }],
      [{ key: "ui-dim-project", value: "garage" }],
      []
    ]);
  });

  test("starts on the first line with the row's, stays on an income or expense category, and counts as typed", () => {
    const started = startingSplitLines("Expenses:Materials", "kitchen-remodel");
    expect(started.map((line) => [line.account, line.project])).toEqual([["Expenses:Materials", "kitchen-remodel"], ["", ""]]);
    expect(splitTyped(started, "Expenses:Materials", "kitchen-remodel")).toBe(false);
    expect(splitTyped([started[0], { ...started[1], project: "garage" }], "Expenses:Materials", "kitchen-remodel")).toBe(true);
    expect(splitTyped([{ ...started[0], project: "" }, started[1]], "Expenses:Materials", "kitchen-remodel")).toBe(true);
    expect(lineWithAccount(started[0], "Income:Sales").project).toBe("kitchen-remodel");
    expect(lineWithAccount(started[0], "Assets:Savings").project).toBe("");
    expect(lineWithAccount(started[0], "").project).toBe("kitchen-remodel");
  });
});

describe("accounts that open after the transaction", () => {
  const bankSide = { name: "Assets:Bank:Checking", openedOn: "2026-12-01", label: "Checking" };
  const categories = [category("Expenses:Supplies", "2026-12-02"), category("Expenses:Meals", "2026-01-01"), category("Expenses:Office:Ink", "2026-12-03")];

  test("are each listed once, the bank side last", () => {
    const late = lateSplitAccounts("2026-09-07", lines(["Expenses:Supplies", "1"], ["Expenses:Meals", "1"], ["Expenses:Supplies", "1"], ["Expenses:Office:Ink", "1"]), categories, bankSide);
    expect(late.map((account) => account.label)).toEqual(["Supplies", "Office › Ink", "Checking"]);
  });

  test("gl-node's list reads the same; one never opened can't be opened earlier", () => {
    const answered = [{ account: "Assets:Bank:Checking", openedOn: "2026-12-01" }, { account: "Expenses:New:Thing", openedOn: "2026-12-04" }];
    expect(lateFromNode(answered, categories, bankSide)?.map((account) => account.label)).toEqual(["New › Thing", "Checking"]);
    expect(lateFromNode([...answered, { account: "Expenses:Gone", openedOn: null }], categories, bankSide)).toBeNull();
    expect(lateFromNode([], categories, bankSide)).toBeNull();
  });
});
