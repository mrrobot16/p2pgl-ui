import { describe, expect, test } from "bun:test";

import type { ChartOfAccountsQuery } from "@/graphql/generated/ledger/chart-of-accounts";
import { chartRows, type ChartAccount } from "@/lib/accounts/chart-rows";
import { parseLastAccounts, rowsAbove, withLastAccount } from "@/lib/accounts/last-account";

function account(name: string, closedOn: string | null = null): ChartAccount {
  return { name, openedOn: "2026-01-01", closedOn, currencies: ["USD"], metadata: [{ key: "ui-type", value: name.startsWith("Assets") ? "bank" : "expenses" }] };
}

function books(accounts: ChartAccount[]): ChartOfAccountsQuery {
  return { accounts, balanceSheet: { exact: true, assets: [], liabilities: [], equity: [] } };
}

describe("what's remembered, per company", () => {
  test("each company keeps its own last account; a later one replaces the earlier", () => {
    let stored = withLastAccount({}, "company-a", "Assets:Bank");
    stored = withLastAccount(stored, "company-b", "Expenses:Rent");
    stored = withLastAccount(stored, "company-a", "Assets:Bank:Checking");
    expect(stored).toEqual({ "company-a": "Assets:Bank:Checking", "company-b": "Expenses:Rent" });
  });

  test("read back: anything that isn't a company-to-name map counts as none", () => {
    expect(parseLastAccounts(JSON.stringify({ "company-a": "Assets:Bank" }))).toEqual({ "company-a": "Assets:Bank" });
    expect(parseLastAccounts(null)).toEqual({});
    expect(parseLastAccounts("not json")).toEqual({});
    expect(parseLastAccounts("[\"Assets:Bank\"]")).toEqual({});
    expect(parseLastAccounts("\"Assets:Bank\"")).toEqual({});
    expect(parseLastAccounts(JSON.stringify({ "company-a": 7, "company-b": "Expenses:Rent" }))).toEqual({ "company-b": "Expenses:Rent" });
  });
});

describe("where the row sits", () => {
  const rows = chartRows(books([account("Assets:Bank"), account("Assets:Bank:Checking"), account("Assets:Bank:Checking:Joint"), account("Expenses:Office:Rent"), account("Assets:Old", "2026-06-30")]));

  test("the rows it's under, the outermost first, to open any collapsed", () => {
    expect(rowsAbove(rows, "Assets:Bank:Checking:Joint")?.map((row) => row.name)).toEqual(["Assets:Bank", "Assets:Bank:Checking"]);
    expect(rowsAbove(rows, "Expenses:Office:Rent")?.map((row) => row.name)).toEqual(["Expenses:Office"]);
    expect(rowsAbove(rows, "Assets:Bank")).toEqual([]);
  });

  test("none for an account that isn't in the chart: made inactive, never there, or a heading that's no account", () => {
    expect(rowsAbove(rows, "Assets:Old")).toBeNull();
    expect(rowsAbove(rows, "Assets:Gone")).toBeNull();
    expect(rowsAbove(rows, "Expenses:Office")).toBeNull();
  });
});
