import { describe, expect, test } from "bun:test";

import { entryAmount, filterEntries, newestFirst, pageOf, type TransactionEntry } from "@/lib/transactions/transaction-rows";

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
    postings: postings.map(([account, number, currency]) => ({ account, amount: amount(number, currency), cost: null, price: null })),
    ...extra
  };
}

const rent = entry("rent", "2026-03-31", [["Expenses:Office:Rent", "500.00"], ["Assets:Bank:Checking", "-500.00"]], { payee: "Landlord", narration: "March rent", metadata: [{ key: "ui-ref", value: "JE-7" }] });
const split = entry("split", "2026-04-01", [["Expenses:Travel", "100.00"], ["Expenses:Meals", "20.50"], ["Expenses:Fees", "1.00", "EUR"], ["Assets:Bank", "-120.50"], ["Assets:Euro", "-1.00", "EUR"]]);

describe("the list's rows", () => {
  test("newest first: gl-node's oldest-first order reversed", () => {
    expect(newestFirst([rent, split]).map((row) => row.txid)).toEqual(["split", "rent"]);
  });

  test("the amount is the entry's debits added up, per currency", () => {
    expect(entryAmount(rent)).toEqual([amount("500")]);
    expect(entryAmount(split)).toEqual([amount("120.5"), amount("1", "EUR")]);
  });

  test("the text filter looks in the number, the payee, the description and the accounts, any case", () => {
    expect(filterEntries([rent, split], "je-7").map((row) => row.txid)).toEqual(["rent"]);
    expect(filterEntries([rent, split], "LANDLORD").map((row) => row.txid)).toEqual(["rent"]);
    expect(filterEntries([rent, split], "march").map((row) => row.txid)).toEqual(["rent"]);
    expect(filterEntries([rent, split], "meals").map((row) => row.txid)).toEqual(["split"]);
    expect(filterEntries([rent, split], " ")).toHaveLength(2);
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
