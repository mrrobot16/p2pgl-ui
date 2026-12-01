import { describe, expect, test } from "bun:test";

import { balancesByAccount, chartRows, filterRows, visibleRows, type ChartAccount } from "@/lib/accounts/chart-rows";

const usd = (number: string) => ({ number, currency: "USD" });

function account(name: string, currencies: string[] = ["USD"], closedOn: string | null = null): ChartAccount {
  return { name, openedOn: "2026-01-01", closedOn, currencies, metadata: [] };
}

const ACCOUNTS = [
  account("Expenses:Office:Rent"),
  account("Assets:Bank:Checking"),
  account("Assets:Bank"),
  account("Liabilities:Card"),
  account("Assets:Cash", ["USD", "EUR"]),
  account("Assets:Old", ["USD"], "2026-06-30"),
  account("Equity:Opening-Balances")
];

const BALANCES = balancesByAccount({
  exact: true,
  assets: [
    { account: "Assets:Bank", balances: [usd("250.50")] },
    { account: "Assets:Bank:Checking", balances: [usd("800.00")] },
    { account: "Assets:Old", balances: [usd("5.00")] }
  ],
  liabilities: [{ account: "Liabilities:Card", balances: [usd("-40.25")] }],
  equity: [
    { account: "Equity:Opening-Balances", balances: [usd("-1000.00")] },
    { account: "Equity:Net-Income", balances: [usd("-10.25")] }
  ]
});

describe("chartRows", () => {
  test("roots in the reports' order, then by name, each row followed by the rows under it; closed accounts left out", () => {
    const rows = chartRows(ACCOUNTS, BALANCES, true);
    expect(rows.map((row) => `${"  ".repeat(row.depth)}${row.label}`)).toEqual([
      "Assets",
      "  Bank",
      "    Checking",
      "  Cash",
      "Liabilities",
      "  Card",
      "Equity",
      "  Opening-Balances",
      "Expenses",
      "  Office",
      "    Rent"
    ]);
    expect(rows.filter((row) => row.account === null).map((row) => row.name)).toEqual(["Assets", "Liabilities", "Equity", "Expenses", "Expenses:Office"]);
  });

  test("balance sheet accounts show their balance; a row with rows under it, its own plus theirs", () => {
    const byName = new Map(chartRows(ACCOUNTS, BALANCES, true).map((row) => [row.name, row]));
    expect(byName.get("Assets:Bank:Checking")?.balance).toEqual([usd("800.00")]);
    expect(byName.get("Assets:Bank")?.balance).toEqual([usd("1050.5")]);
    // The closed account isn't listed, so it isn't in the sum either.
    expect(byName.get("Assets")?.balance).toEqual([usd("1050.5")]);
    expect(byName.get("Assets:Cash")?.balance).toEqual([]);
    expect(byName.get("Liabilities:Card")?.balance).toEqual([usd("-40.25")]);
    // Net Income is no account: Equity is its accounts only.
    expect(byName.get("Equity")?.balance).toEqual([usd("-1000")]);
  });

  test("income and expense accounts show no balance", () => {
    const byName = new Map(chartRows(ACCOUNTS, BALANCES, true).map((row) => [row.name, row]));
    expect(byName.get("Expenses:Office:Rent")?.balance).toBeNull();
    expect(byName.get("Expenses")?.balance).toBeNull();
  });

  test("when gl-node rounded a figure, accounts keep their own balance and no sum shows", () => {
    const byName = new Map(chartRows(ACCOUNTS, BALANCES, false).map((row) => [row.name, row]));
    expect(byName.get("Assets:Bank:Checking")?.balance).toEqual([usd("800.00")]);
    expect(byName.get("Assets:Bank")?.balance).toBeNull();
    expect(byName.get("Assets")?.balance).toBeNull();
  });

  test("a zero balance takes the currency when the row's accounts all take exactly one", () => {
    const byName = new Map(chartRows(ACCOUNTS, BALANCES, true).map((row) => [row.name, row]));
    expect(byName.get("Assets:Bank")?.zeroCurrency).toBe("USD");
    expect(byName.get("Assets:Cash")?.zeroCurrency).toBeNull();
    expect(byName.get("Assets")?.zeroCurrency).toBeNull();
  });
});

describe("visibleRows and filterRows", () => {
  const rows = chartRows(ACCOUNTS, BALANCES, true);

  test("a collapsed row hides the rows under it, not its own", () => {
    expect(visibleRows(rows, new Set(["Assets:Bank", "Expenses"])).map((row) => row.name)).toEqual([
      "Assets",
      "Assets:Bank",
      "Assets:Cash",
      "Liabilities",
      "Liabilities:Card",
      "Equity",
      "Equity:Opening-Balances",
      "Expenses"
    ]);
  });

  test("filtering by name keeps the matches and the rows above them, any case; the sums stay the whole chart's", () => {
    const filtered = filterRows(rows, "check");
    expect(filtered.map((row) => row.name)).toEqual(["Assets", "Assets:Bank", "Assets:Bank:Checking"]);
    expect(filtered[0].balance).toEqual([usd("1050.5")]);
    expect(filterRows(rows, "  ")).toHaveLength(rows.length);
    expect(filterRows(rows, "nothing like it")).toEqual([]);
  });
});

describe("filterRows by account type", () => {
  test("the accounts of the type, with the rows above them; one without a type shows under All only", () => {
    const typed = [
      { ...account("Assets:Bank:Checking"), metadata: [{ key: "ui-type", value: "bank" }] },
      { ...account("Assets:Cash"), metadata: [{ key: "ui-type", value: "other-current-asset" }] },
      account("Assets:Bank")
    ];
    const rows = chartRows(typed, new Map(), true);
    expect(filterRows(rows, "", "bank").map((row) => row.name)).toEqual(["Assets", "Assets:Bank", "Assets:Bank:Checking"]);
    expect(filterRows(rows, "cash", "bank")).toEqual([]);
    expect(filterRows(rows, "", null)).toHaveLength(rows.length);
  });
});
