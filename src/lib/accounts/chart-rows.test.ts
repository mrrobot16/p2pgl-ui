import { describe, expect, test } from "bun:test";

import type { ChartOfAccountsQuery } from "@/graphql/generated/ledger/chart-of-accounts";
import { CHART_FILTERS, filterRows, type ChartFilter } from "@/lib/accounts/chart-filter";
import { CHART_TYPES, chartRows, visibleRows, type ChartAccount, type ChartRow } from "@/lib/accounts/chart-rows";
import { chartSortValue, nextChartSort, readChartSort, type ChartSort, type ChartSortColumn } from "@/lib/accounts/chart-sort";
import type { Amount } from "@/lib/money/amounts";

const usd = (number: string): Amount => ({ number, currency: "USD" });
const eur = (number: string): Amount => ({ number, currency: "EUR" });

type Options = { type?: string; detailType?: string; currencies?: string[]; closedOn?: string };

function account(name: string, { type, detailType, currencies = ["USD"], closedOn }: Options = {}): ChartAccount {
  const metadata = [...(type ? [{ key: "ui-type", value: type }] : []), ...(detailType ? [{ key: "ui-detail-type", value: detailType }] : [])];
  return { name, openedOn: "2026-01-01", closedOn: closedOn ?? null, currencies, metadata };
}

/** Books with these accounts; `balances` in stored signs, by account. */
function books(accounts: ChartAccount[], balances: Record<string, Amount[]> = {}, exact = true): ChartOfAccountsQuery {
  const under = (root: string) => Object.entries(balances).filter(([name]) => name.startsWith(`${root}:`)).map(([name, amounts]) => ({ account: name, balances: amounts }));
  return { accounts, balanceSheet: { exact, assets: under("Assets"), liabilities: under("Liabilities"), equity: under("Equity") } };
}

const indented = (rows: readonly ChartRow[]) => rows.map((row) => `${"  ".repeat(row.depth)}${row.label}${row.account ? "" : " (heading)"}`);
const names = (rows: readonly ChartRow[]) => rows.map((row) => row.name);

describe("the order", () => {
  test("the 15 types as QuickBooks lists them, with no root rows; accounts with no type after their root's types, or after Income and Expenses", () => {
    const root = (type: string) => (/asset|bank|receivable/.test(type) ? "Assets" : /liability|payable|card/.test(type) ? "Liabilities" : type === "equity" ? "Equity" : /income/.test(type) ? "Income" : "Expenses");
    const typed = [...CHART_TYPES].reverse().map((type) => account(`${root(type)}:A-${type}`, { type }));
    const untyped = ["Assets", "Liabilities", "Equity", "Income", "Expenses"].map((each) => account(`${each}:None`));
    const rows = chartRows(books([...untyped, ...typed]));
    expect(names(rows)).toEqual([
      "Assets:A-bank",
      "Assets:A-accounts-receivable",
      "Assets:A-other-current-asset",
      "Assets:A-fixed-asset",
      "Assets:A-other-asset",
      "Assets:None",
      "Liabilities:A-accounts-payable",
      "Liabilities:A-credit-card",
      "Liabilities:A-other-current-liability",
      "Liabilities:A-long-term-liability",
      "Liabilities:None",
      "Equity:A-equity",
      "Equity:None",
      "Income:A-income",
      "Income:None",
      "Expenses:A-cost-of-goods-sold",
      "Expenses:A-expenses",
      "Expenses:None",
      "Income:A-other-income",
      "Expenses:A-other-expense"
    ]);
    expect(rows.every((row) => row.depth === 0)).toBe(true);
  });

  test("by name within a type, subaccounts under their parent, a name part that is no account a heading; closed accounts left out", () => {
    const rows = chartRows(books([account("Expenses:Office:Rent"), account("Assets:Cash"), account("Assets:Bank:Checking"), account("Assets:Bank"), account("Assets:Old", { closedOn: "2026-06-30" })]));
    expect(indented(rows)).toEqual(["Bank", "  Checking", "Cash", "Office (heading)", "  Rent"]);
  });

  test("with no type of its own, an account is listed under its nearest parent's, a closed parent's too; a type of another root counts as none", () => {
    const rows = chartRows(
      books([
        account("Assets:Bank", { type: "bank", closedOn: "2026-06-30" }),
        account("Assets:Bank:Checking"),
        account("Assets:Wrong", { type: "credit-card" }),
        account("Assets:Bank:Wrong", { type: "expenses" })
      ])
    );
    expect(rows.map((row) => [row.name, row.listedType, row.ownType])).toEqual([
      ["Assets:Bank", "bank", null],
      ["Assets:Bank:Checking", "bank", null],
      ["Assets:Bank:Wrong", "bank", null],
      ["Assets:Wrong", null, null]
    ]);
  });

  test("a subaccount of another type is listed with its own, under its parent's name as a heading; each is summed and collapsed apart", () => {
    const rows = chartRows(
      books(
        [account("Assets:Main", { type: "bank" }), account("Assets:Main:Checking"), account("Assets:Main:Deposit", { type: "other-asset" })],
        { "Assets:Main": [usd("1.10")], "Assets:Main:Checking": [usd("2.20")], "Assets:Main:Deposit": [usd("40.00")] }
      )
    );
    expect(indented(rows)).toEqual(["Main", "  Checking", "Main (heading)", "  Deposit"]);
    expect(rows.map((row) => row.balance)).toEqual([[usd("3.3")], [usd("2.20")], [usd("40")], [usd("40.00")]]);
    expect(new Set(rows.map((row) => row.key)).size).toBe(4);
    expect(indented(visibleRows(rows, new Set([rows[2].key])))).toEqual(["Main", "  Checking", "Main (heading)"]);
  });
});

describe("balances", () => {
  const ACCOUNTS = [account("Assets:Bank"), account("Assets:Bank:Checking"), account("Assets:Bank:Old", { closedOn: "2026-06-30" }), account("Assets:Cash", { currencies: ["USD", "EUR"] }), account("Liabilities:Card"), account("Expenses:Rent")];
  const BALANCES = { "Assets:Bank": [usd("250.50")], "Assets:Bank:Checking": [usd("800.00")], "Assets:Bank:Old": [usd("5.00")], "Liabilities:Card": [usd("-40.25")], "Equity:Net-Income": [usd("-10.25")] };
  const byName = (exact: boolean) => new Map(chartRows(books(ACCOUNTS, BALANCES, exact)).map((row) => [row.name, row]));

  test("a parent's is its own plus its listed subaccounts'; a liability's is turned positive; income and expenses have none", () => {
    const rows = byName(true);
    expect(rows.get("Assets:Bank")?.balance).toEqual([usd("1050.5")]);
    expect(rows.get("Assets:Bank:Checking")?.balance).toEqual([usd("800.00")]);
    expect(rows.get("Assets:Cash")?.balance).toEqual([]);
    expect(rows.get("Liabilities:Card")?.balance).toEqual([usd("40.25")]);
    expect(rows.get("Expenses:Rent")?.balance).toBeNull();
    expect(rows.has("Equity:Net-Income")).toBe(false);
  });

  test("when gl-node rounded a figure, accounts keep their own balance and no sum shows", () => {
    expect(byName(false).get("Assets:Bank")?.balance).toBeNull();
    expect(byName(false).get("Assets:Bank:Checking")?.balance).toEqual([usd("800.00")]);
  });

  test("a zero balance takes the currency when the row's accounts all take exactly one", () => {
    expect(byName(true).get("Assets:Bank")?.zeroCurrency).toBe("USD");
    expect(byName(true).get("Assets:Cash")?.zeroCurrency).toBeNull();
  });

  test("the bank's own balance for an account it imports to, a liability's turned positive; two bank accounts aren't added up", () => {
    const bankAccount = (accountId: string, ledgerAccount: string | null, currentBalance: Amount | null) => ({ accountId, ledgerAccount, currentBalance, balanceReadAt: null });
    const connectedBanks = [
      {
        institutionName: "First Bank",
        accounts: [bankAccount("one", "Assets:Cash", usd("10.00")), bankAccount("two", "Assets:Cash", usd("5.00")), bankAccount("card", "Liabilities:Card", usd("-40.00")), bankAccount("unread", "Assets:Bank", null), bankAccount("unmatched", null, usd("9.00"))]
      }
    ];
    const rows = chartRows({ ...books(ACCOUNTS, BALANCES), connectedBanks });
    const shown = Object.fromEntries(rows.map((row) => [row.name, row.bankBalances.map((each) => each.amount)]));
    expect(shown).toEqual({ "Assets:Bank": [], "Assets:Bank:Checking": [], "Assets:Cash": [usd("10.00"), usd("5.00")], "Liabilities:Card": [usd("40")], "Expenses:Rent": [] });
  });
});

describe("sorting", () => {
  const ACCOUNTS = [
    account("Assets:Bravo", { type: "bank", detailType: "Savings" }),
    account("Assets:Bravo:Zulu", { detailType: "Checking" }),
    account("Assets:Bravo:Alpha"),
    account("Assets:Euro", { type: "fixed-asset", detailType: "Land", currencies: ["EUR"] }),
    account("Assets:Any", { currencies: [] }),
    account("Liabilities:Card", { type: "credit-card", detailType: "Credit Card" }),
    account("Expenses:Delta", { type: "expenses", currencies: ["CAD", "USD"] })
  ];
  const BALANCES = { "Assets:Bravo": [usd("-9.00")], "Assets:Bravo:Zulu": [usd("3.00")], "Assets:Bravo:Alpha": [usd("5.00")], "Assets:Euro": [eur("900.00")], "Liabilities:Card": [usd("-100.00")] };
  const connectedBanks = [
    {
      institutionName: null,
      accounts: [
        { accountId: "one", ledgerAccount: "Liabilities:Card", currentBalance: usd("-20.00"), balanceReadAt: null },
        { accountId: "two", ledgerAccount: "Assets:Bravo", currentBalance: usd("7.00"), balanceReadAt: null }
      ]
    }
  ];
  const sorted = (column: ChartSortColumn, down = false) => chartRows({ ...books(ACCOUNTS, BALANCES), connectedBanks }, { column, down }).map((row) => row.label);

  test("by name, up and down; subaccounts stay under their parent, sorted among themselves", () => {
    expect(sorted("name")).toEqual(["Any", "Bravo", "Alpha", "Zulu", "Card", "Delta", "Euro"]);
    expect(sorted("name", true)).toEqual(["Euro", "Delta", "Card", "Bravo", "Zulu", "Alpha", "Any"]);
  });

  test("by type and detail type, the blanks last either way", () => {
    expect(sorted("type")).toEqual(["Bravo", "Alpha", "Zulu", "Card", "Delta", "Euro", "Any"]);
    expect(sorted("type", true)).toEqual(["Euro", "Delta", "Card", "Bravo", "Alpha", "Zulu", "Any"]);
    expect(sorted("detail-type")).toEqual(["Card", "Euro", "Bravo", "Zulu", "Alpha", "Any", "Delta"]);
    expect(sorted("detail-type", true)).toEqual(["Bravo", "Zulu", "Alpha", "Euro", "Card", "Any", "Delta"]);
  });

  test("by currency", () => {
    expect(sorted("currency")).toEqual(["Any", "Delta", "Euro", "Bravo", "Alpha", "Zulu", "Card"]);
    expect(sorted("currency", true)).toEqual(["Bravo", "Alpha", "Zulu", "Card", "Euro", "Delta", "Any"]);
  });

  test("by balance as shown: by currency, then amount; a zero with no currency in the books' main one; none last either way", () => {
    expect(sorted("balance")).toEqual(["Euro", "Bravo", "Zulu", "Alpha", "Any", "Card", "Delta"]);
    expect(sorted("balance", true)).toEqual(["Card", "Any", "Bravo", "Alpha", "Zulu", "Euro", "Delta"]);
  });

  test("by bank balance, the blanks last either way, in type order", () => {
    expect(sorted("bank-balance")).toEqual(["Bravo", "Alpha", "Zulu", "Card", "Euro", "Any", "Delta"]);
    expect(sorted("bank-balance", true)).toEqual(["Card", "Bravo", "Alpha", "Zulu", "Euro", "Any", "Delta"]);
  });

  test("amounts are compared exactly, not as text or JavaScript numbers", () => {
    const rows = chartRows(books([account("Assets:A"), account("Assets:B"), account("Assets:C")], { "Assets:A": [usd("9007199254740993.02")], "Assets:B": [usd("9007199254740993.01")], "Assets:C": [usd("10")] }), { column: "balance", down: false });
    expect(rows.map((row) => row.label)).toEqual(["C", "B", "A"]);
  });

  test("a heading's clicks: up, down, then type order; kept in the address", () => {
    const clicks: (ChartSort | null)[] = [null];
    for (let click = 0; click < 3; click += 1) clicks.push(nextChartSort(clicks[click], "detail-type"));
    expect(clicks.map(chartSortValue)).toEqual(["", "detail-type", "detail-type-down", ""]);
    expect(nextChartSort({ column: "name", down: true }, "type")).toEqual({ column: "type", down: false });
    for (const sort of clicks) expect(readChartSort(chartSortValue(sort))).toEqual(sort);
    expect(readChartSort("sideways")).toBeNull();
    expect(readChartSort(null)).toBeNull();
  });
});

describe("filterRows", () => {
  const ROWS = chartRows(
    books(
      [
        account("Assets:Bank", { type: "bank" }),
        account("Assets:Bank:Checking"),
        account("Assets:Stock", { type: "other-current-asset" }),
        account("Assets:Owed", { type: "accounts-receivable" }),
        account("Assets:Van", { type: "fixed-asset" }),
        account("Assets:Loose"),
        account("Liabilities:Bills", { type: "accounts-payable" }),
        account("Liabilities:Card", { type: "credit-card" }),
        account("Liabilities:Tax", { type: "other-current-liability", detailType: "Payroll Tax Payable" }),
        account("Liabilities:Loan", { type: "long-term-liability" }),
        account("Expenses:Pay", { type: "expenses", detailType: "Payroll Expenses" }),
        account("Expenses:Pay:Bonus"),
        account("Expenses:Pay:Travel", { type: "expenses", detailType: "Travel" }),
        account("Expenses:Wages", { type: "expenses", detailType: "Payroll Wage Expenses" }),
        account("Income:Sales", { type: "income" })
      ],
      { "Assets:Bank": [usd("1.00")], "Assets:Bank:Checking": [usd("2.00")] }
    )
  );
  const found = (filter: ChartFilter, text = "") => filterRows(ROWS, text, filter).map((row) => row.label);

  test("by name, any case, with the rows above; the sums stay the whole chart's", () => {
    const rows = filterRows(ROWS, "CHECK");
    expect(names(rows)).toEqual(["Assets:Bank", "Assets:Bank:Checking"]);
    expect(rows[0].balance).toEqual([usd("3")]);
    expect(filterRows(ROWS, "  ")).toHaveLength(ROWS.length);
    expect(filterRows(ROWS, "nothing like it")).toEqual([]);
  });

  test("a parent listed under two types: only the one above the match stays", () => {
    const rows = chartRows(books([account("Assets:Main", { type: "bank" }), account("Assets:Main:Deposit", { type: "other-asset" })]));
    expect(indented(filterRows(rows, "", "other-asset"))).toEqual(["Main (heading)", "  Deposit"]);
    expect(indented(filterRows(rows, "", "bank"))).toEqual(["Main"]);
  });

  test("each group", () => {
    expect(found("balance-sheet")).toEqual(["Bank", "Checking", "Owed", "Stock", "Van", "Loose", "Bills", "Card", "Tax", "Loan"]);
    expect(found("profit-and-loss")).toEqual(["Sales", "Pay", "Bonus", "Travel", "Wages"]);
    expect(found("current-assets")).toEqual(["Bank", "Checking", "Owed", "Stock"]);
    expect(found("current-liabilities")).toEqual(["Bills", "Card", "Tax"]);
    // Bonus goes by Pay's type, so by its detail type too; Travel has its own.
    expect(found("payroll-expenses")).toEqual(["Pay", "Bonus", "Wages"]);
  });

  test("a type finds those listed under it; No type, every account with none of its own", () => {
    expect(found("bank")).toEqual(["Bank", "Checking"]);
    expect(found("bank", "loose")).toEqual([]);
    expect(found("no-type")).toEqual(["Bank", "Checking", "Loose", "Pay", "Bonus"]);
    expect(CHART_FILTERS).toHaveLength(1 + 6 + 15);
  });
});
