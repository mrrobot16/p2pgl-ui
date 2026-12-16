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

  test("one project's lines, as gl-node's report counts them: a line's own project, else its entry's; null for those with none", () => {
    const project = (value: string) => [{ key: "ui-dim-project", value }];
    const line = (number: string, metadata: { key: string; value: string }[] = []) => ({ account: "Expenses:Labor", amount: usd(number), metadata });
    const bank = { account: "Assets:Bank", amount: usd("-1.00"), metadata: project("kitchen") };
    const journal = [
      { txid: "own", date: "2026-01-01", payee: null, narration: "Own", metadata: [], postings: [line("1.00", project("kitchen")), line("2.00", project("garage")), line("3.00"), bank] },
      { txid: "entry", date: "2026-01-02", payee: null, narration: "Entry's", metadata: project("kitchen"), postings: [line("4.00"), line("5.00", project("garage")), line("6.00", project("")), bank] }
    ];
    const amounts = (ofProject?: string | null) => drillEntries("Expenses:Labor", journal, ofProject).map((entry) => entry.amount.number);
    expect(amounts("kitchen")).toEqual(["4.00", "1.00"]);
    expect(amounts("garage")).toEqual(["5.00", "2.00"]);
    // None of its own and none on its entry, or an empty one of its own.
    expect(amounts(null)).toEqual(["6.00", "3.00"]);
    expect(amounts()).toEqual(["4.00", "5.00", "6.00", "1.00", "2.00", "3.00"]);
    // Entries asked for without their lines' keys count under their entry's alone.
    expect(drillEntries("Income:Sales", entries, null)).toHaveLength(3);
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
