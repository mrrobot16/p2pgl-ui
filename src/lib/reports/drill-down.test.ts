import { describe, expect, test } from "bun:test";

import { buildReportSections } from "@/lib/reports/account-tree";
import { drillAccounts, drillEntries, entriesOfPayee } from "@/lib/reports/drill-down";
import { NO_NAMES } from "@/lib/accounts/account-display";

const usd = (number: string) => ({ number, currency: "USD" });

describe("drillAccounts", () => {
  test("every account with a figure of its own in the column, in the table's order, with the report's figure", () => {
    const [expenses] = buildReportSections(
      [
        { account: "Expenses:Office", columns: [[usd("5.00")], []] },
        { account: "Expenses:Office:Supplies", columns: [[usd("40.25")], [usd("19.75")]] },
        { account: "Expenses:Travel:Hotels", columns: [[], [usd("120.00")]] }
      ],
      2, NO_NAMES
    );
    expect(drillAccounts(expenses.nodes, 0)).toEqual([
      { name: "Expenses:Office", title: "Expenses › Office", total: [usd("5.00")] },
      { name: "Expenses:Office:Supplies", title: "Expenses › Office › Supplies", total: [usd("40.25")] }
    ]);
    expect(drillAccounts(expenses.nodes, 1).map((account) => account.name)).toEqual(["Expenses:Office:Supplies", "Expenses:Travel:Hotels"]);
  });
});

describe("drillEntries", () => {
  const entries = [
    { txid: "first", date: "2026-02-03", payee: "Customer", narration: "Sale", metadata: [{ key: "ui-ref", value: "7" }], postings: [{ account: "Assets:Bank", amount: usd("250.50") }, { account: "Income:Sales", amount: usd("-250.50") }] },
    { txid: "second", date: "2026-03-01", payee: "Shop", narration: null, metadata: [], postings: [{ account: "Income:Sales", amount: usd("-10.00") }, { account: "Income:Sales", amount: usd("-5.00") }, { account: "Assets:Bank", amount: usd("15.00") }] }
  ];

  test("the account's postings, newest first, one line each, the narration else the payee, the entry's number", () => {
    expect(drillEntries("Income:Sales", entries)).toEqual([
      { key: "second:0", date: "2026-03-01", description: "Shop", reference: "", amount: usd("-10.00") },
      { key: "second:1", date: "2026-03-01", description: "Shop", reference: "", amount: usd("-5.00") },
      { key: "first:1", date: "2026-02-03", description: "Sale", reference: "7", amount: usd("-250.50") }
    ]);
  });

  test("no entries, no lines", () => {
    expect(drillEntries("Expenses:Rent", entries)).toEqual([]);
  });
});

describe("entriesOfPayee", () => {
  const entry = (txid: string, payee: string | null) => ({ txid, date: "2026-02-03", payee, narration: null, metadata: [], postings: [] });
  const entries = [entry("first", "Amazon"), entry("second", "AMAZON"), entry("third", null), entry("fourth", ""), entry("fifth", "Amazon")];

  test("the payee as written", () => {
    expect(entriesOfPayee(entries, "Amazon").map(({ txid }) => txid)).toEqual(["first", "fifth"]);
  });

  test("none, or an empty one, is no payee", () => {
    expect(entriesOfPayee(entries, null).map(({ txid }) => txid)).toEqual(["third", "fourth"]);
  });
});
