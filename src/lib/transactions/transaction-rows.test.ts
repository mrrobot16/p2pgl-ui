import { describe, expect, test } from "bun:test";

import { NO_NAMES } from "@/lib/accounts/account-display";
import { entryAmount, filterEntries, listPage, pageOf, type TransactionEntry } from "@/lib/transactions/transaction-rows";

const amount = (number: string, currency = "USD") => ({ number, currency });

function entry(txid: string, date: string, postings: [string, string, string?][], extra: Partial<TransactionEntry> = {}): TransactionEntry {
  return {
    txid,
    date,
    flag: "*",
    payee: null,
    narration: null,
    tags: [],
    links: [],
    enteredBy: null,
    metadata: [],
    postings: postings.map(([account, number, currency]) => ({ account, amount: amount(number, currency), cost: null, price: null, metadata: [] })),
    ...extra
  };
}

const rent = entry("rent", "2026-03-31", [["Expenses:Office:Rent", "500.00"], ["Assets:Bank:Checking", "-500.00"]], { payee: "Landlord", narration: "March rent", metadata: [{ key: "ui-ref", value: "JE-7" }] });
const split = entry("split", "2026-04-01", [["Expenses:Travel", "100.00"], ["Expenses:Meals", "20.50"], ["Expenses:Fees", "1.00", "EUR"], ["Assets:Bank", "-120.50"], ["Assets:Euro", "-1.00", "EUR"]]);

describe("the list's rows", () => {
  test("the amount is the entry's debits added up, per currency", () => {
    expect(entryAmount(rent)).toEqual([amount("500")]);
    expect(entryAmount(split)).toEqual([amount("120.5"), amount("1", "EUR")]);
  });

  test("the text filter looks in the number, the payee, the description and the accounts by either name, any case", () => {
    expect(filterEntries([rent, split], "je-7", NO_NAMES).map((row) => row.txid)).toEqual(["rent"]);
    expect(filterEntries([rent, split], "LANDLORD", NO_NAMES).map((row) => row.txid)).toEqual(["rent"]);
    expect(filterEntries([rent, split], "march", NO_NAMES).map((row) => row.txid)).toEqual(["rent"]);
    expect(filterEntries([rent, split], "meals", NO_NAMES).map((row) => row.txid)).toEqual(["split"]);
    expect(filterEntries([rent, split], " ", NO_NAMES)).toHaveLength(2);
    const typed = new Map([["Expenses:Office:Rent", "Office Rent"]]);
    expect(filterEntries([rent, split], "office rent", typed).map((row) => row.txid)).toEqual(["rent"]);
    expect(filterEntries([rent, split], "expenses:office:rent", typed).map((row) => row.txid)).toEqual(["rent"]);
  });
});

describe("listPage", () => {
  test("a page of gl-node's total: where it starts, and the pager's words", () => {
    expect(listPage(10_000, 0)).toEqual({ pageIndex: 0, pageCount: 100, offset: 0, label: "1 - 100 of 10,000" });
    expect(listPage(10_000, 99)).toEqual({ pageIndex: 99, pageCount: 100, offset: 9900, label: "9,901 - 10,000 of 10,000" });
    expect(listPage(2345, 23)).toMatchObject({ offset: 2300, label: "2,301 - 2,345 of 2,345" });
  });

  test("Last is the last page's offset straight away; a page past the end is the last; none is 0", () => {
    expect(listPage(2345, 9999)).toMatchObject({ pageIndex: 23, offset: 2300 });
    expect(listPage(0, 3)).toEqual({ pageIndex: 0, pageCount: 1, offset: 0, label: "0" });
  });
});

describe("pageOf", () => {
  const rows = Array.from({ length: 2345 }, (unused, index) => index);

  test("100 rows a page, with QuickBooks' words", () => {
    expect(pageOf(rows, 0)).toMatchObject({ pageIndex: 0, pageCount: 24, label: "1 - 100 of 2,345" });
    expect(pageOf(rows, 23)).toMatchObject({ pageIndex: 23, label: "2,301 - 2,345 of 2,345" });
    expect(pageOf(rows, 23).rows).toHaveLength(45);
  });

  test("a page past the end is the last; nothing is 0", () => {
    expect(pageOf(rows, 99).pageIndex).toBe(23);
    expect(pageOf([], 0)).toMatchObject({ rows: [], pageCount: 1, label: "0" });
  });
});
