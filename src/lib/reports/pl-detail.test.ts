import { describe, expect, test } from "bun:test";

import { PlDetailLinesFragmentDoc } from "@/graphql/generated/ledger/pl-detail";
import { FIRST_LIMIT, MORE_LIMIT, linesWithin, loadMoreLines, morePages, selectionWeight, type DetailLine } from "@/lib/reports/pl-detail-lines";
import { accountChoices, collapsibleKeys, detailRows, findAccount, joinLines, lineBalance, lineCount, plDetailReport, sectionKey } from "@/lib/reports/pl-detail";

const usd = (number: string) => ({ number, currency: "USD" });
const figure = (account: string, number: string) => ({ account, balances: [usd(number)] });

let lineNumber = 0;
function line(account: string, date: string, amount: string, periodBalance: string, others: string[] = ["Assets:Bank"], extra: Partial<DetailLine> = {}): DetailLine {
  lineNumber += 1;
  return {
    id: `line-${lineNumber}`,
    account,
    txid: `tx-${lineNumber}`,
    date,
    flag: "*",
    payee: "Payee",
    narration: "Memo",
    amount: usd(amount),
    periodBalance: [usd(periodBalance)],
    exact: true,
    otherAccounts: others,
    entryMetadata: [],
    ...extra
  };
}

// The small company's 2026 (stored signs: income negative), and its lines.
const statement = {
  from: "2026-01-01",
  to: "2026-12-31",
  exact: true,
  income: [figure("Income:Sales", "-250.50"), figure("Income:Services:Consulting", "-300.00")],
  expenses: [figure("Expenses:Office:Rent", "500.00"), figure("Expenses:Office:Supplies", "40.25")],
  net: [usd("10.25")]
};
const lines = {
  Income: [line("Income:Sales", "2026-02-03", "-250.50", "-250.50"), line("Income:Services:Consulting", "2026-03-10", "-300.00", "-300.00")],
  Expenses: [line("Expenses:Office:Rent", "2026-03-31", "500.00", "500.00"), line("Expenses:Office:Supplies", "2026-02-04", "40.25", "40.25", ["Liabilities:Card"])]
};

describe("the request's size", () => {
  test("a selection weighs a field each, its fields on top", () => {
    expect(selectionWeight("fragment A on B { total rows { id amount { number currency } } }")).toBe(6);
  });

  test("a page asks for no more lines than its weight lets fit, and 10,000 at most", () => {
    expect(linesWithin(1792, 20)).toBe(8500);
    expect(linesWithin(4096, 20)).toBe(10_000);
    expect(linesWithin(100, 20)).toBe(400);
    expect(linesWithin(10, 20)).toBe(100);
  });

  test("the first request's two pages and incomeStatement fit in gl-node's 4,096", () => {
    const weight = selectionWeight(PlDetailLinesFragmentDoc.toString());
    const pageWeight = (limit: number) => Math.max(512, Math.floor(limit / 100) * (weight + 1));
    expect(2 * pageWeight(FIRST_LIMIT) + 512).toBeLessThanOrEqual(4096);
    expect(2 * pageWeight(FIRST_LIMIT + 100) + 512).toBeGreaterThan(4096);
    expect(pageWeight(MORE_LIMIT)).toBeLessThanOrEqual(4096);
  });

  test("the next pages reach each root's total from where the first stopped", () => {
    expect(morePages({ Income: { loaded: 10, total: 10 }, Expenses: { loaded: FIRST_LIMIT, total: FIRST_LIMIT + MORE_LIMIT + 1 } })).toEqual([
      { root: "Expenses", offset: FIRST_LIMIT, limit: MORE_LIMIT },
      { root: "Expenses", offset: FIRST_LIMIT + MORE_LIMIT, limit: MORE_LIMIT }
    ]);
  });

  test("the next pages are asked for together and joined in order after the first", async () => {
    const sent: unknown[] = [];
    const more = await loadMoreLines(
      async (requests) => {
        sent.push(...requests.map((request) => request.variables));
        return requests.map((request, index) => ({ registerPage: { total: 3, rows: [line(String(request.variables.account), "2026-01-01", "1", "1", [], { id: `more-${index}` })] } }));
      },
      JSON.stringify({ from: "2026-01-01", to: "2026-12-31", pages: [{ root: "Expenses", offset: 1, limit: 1 }, { root: "Expenses", offset: 2, limit: 1 }] })
    );
    expect(sent).toEqual([
      { account: "Expenses", from: "2026-01-01", to: "2026-12-31", limit: 1, offset: 1 },
      { account: "Expenses", from: "2026-01-01", to: "2026-12-31", limit: 1, offset: 2 }
    ]);
    const joined = joinLines({ Income: [], Expenses: [line("Expenses:Rent", "2026-01-01", "1", "1", [], { id: "first" })] }, more);
    expect(joined.Expenses.map((each) => each.id)).toEqual(["first", "more-0", "more-1"]);
    expect(await loadMoreLines(async () => [], JSON.stringify({ from: "2026-01-01", to: "2026-12-31", pages: [] }))).toEqual({ Income: [], Expenses: [] });
  });
});

describe("plDetailReport", () => {
  test("nests the accounts as the Profit and Loss, each with its lines", () => {
    const report = plDetailReport(statement, lines);
    const [income, expenses] = report.sections;
    expect(income.accounts.map((account) => account.name)).toEqual(["Income:Sales", "Income:Services"]);
    expect(income.accounts[1].own).toBeNull();
    expect(income.accounts[1].children[0].lines.map((each) => each.date)).toEqual(["2026-03-10"]);
    expect(expenses.accounts[0].total).toEqual([usd("540.25")]);
    expect(accountChoices(report).map((choice) => choice.label)).toEqual(["Sales", "Services", "Services › Consulting", "Office", "Office › Rent", "Office › Supplies"].map((label) => (label.startsWith("Sales") || label.startsWith("Services") ? `Income › ${label}` : `Expenses › ${label}`)));
    expect(lineCount(report.sections.flatMap((section) => section.accounts))).toBe(4);
  });

  test("keeps an account whose lines come to nothing, with a zero total; leaves out one with neither", () => {
    const refunded = { Income: [line("Income:Refunds", "2026-01-05", "-10", "-10"), line("Income:Refunds", "2026-01-06", "10", "0")], Expenses: [] };
    const report = plDetailReport({ ...statement, income: [figure("Income:Refunds", "0")], expenses: [] }, refunded);
    expect(report.sections[0].accounts.map((account) => [account.name, account.own, account.lines.length])).toEqual([["Income:Refunds", [], 2]]);
    expect(report.sections[1].accounts).toEqual([]);
    const totalRow = detailRows(report, null, new Set()).find((row) => row.key === "Income:Refunds total");
    expect(totalRow).toMatchObject({ figures: [] });
  });
});

describe("detailRows", () => {
  const report = plDetailReport(statement, lines);

  test("one table: section, account headings, lines, Total for each, then the net rows; income shown positive", () => {
    const rows = detailRows(report, null, new Set());
    expect(rows.map((row) => (row.kind === "line" ? `  ${row.line.date}` : row.label))).toEqual([
      "Income",
      "Sales",
      "  2026-02-03",
      "Total for Sales",
      "Services",
      "Consulting",
      "  2026-03-10",
      "Total for Consulting",
      "Total for Services",
      "Total for Income",
      "Expenses",
      "Office",
      "Rent",
      "  2026-03-31",
      "Total for Rent",
      "Supplies",
      "  2026-02-04",
      "Total for Supplies",
      "Total for Office",
      "Total for Expenses",
      "Net Operating Income",
      "Net Income"
    ]);
    const sale = rows.find((row) => row.kind === "line" && row.line.account === "Income:Sales");
    expect(sale).toMatchObject({ amount: usd("250.5"), balance: usd("250.5") });
    expect(rows.find((row) => row.key === "section:Income total")).toMatchObject({ figures: [usd("550.5")], strong: true });
    expect(rows.find((row) => row.key === "Income:Sales total")).toMatchObject({ figures: [usd("250.5")], depth: 0 });
    expect(rows.find((row) => row.key === "net-income")).toMatchObject({ figures: [usd("10.25")] });
  });

  test("a leaf's total is gl-node's figure, never its lines added up", () => {
    const rows = detailRows(plDetailReport({ ...statement, income: [figure("Income:Sales", "-999.00")] }, { Income: [lines.Income[0]], Expenses: [] }), null, new Set());
    expect(rows.find((row) => row.key === "Income:Sales total")).toMatchObject({ figures: [usd("999")] });
  });

  test("when gl-node rounded a figure, the added totals are left out; leaves' figures and Net Income stay", () => {
    const rows = detailRows(plDetailReport({ ...statement, exact: false }, lines), null, new Set());
    expect(rows.some((row) => row.key === "section:Income total" || row.key === "Expenses:Office total")).toBe(false);
    expect(rows.find((row) => row.key === "Expenses:Office")).toMatchObject({ figures: null });
    expect(rows.find((row) => row.key === "Expenses:Office:Rent total")).toMatchObject({ figures: [usd("500.00")] });
    expect(rows.filter((row) => row.kind === "net")).toHaveLength(2);
  });

  test("collapsed: a section or account is its heading with its total", () => {
    const rows = detailRows(report, null, new Set([sectionKey("Income"), "Expenses:Office:Rent"]));
    expect(rows.slice(0, 2).map((row) => row.key)).toEqual(["section:Income", "section:Expenses"]);
    expect(rows[0]).toMatchObject({ collapsed: true, figures: [usd("550.5")] });
    const rent = rows.findIndex((row) => row.key === "Expenses:Office:Rent");
    expect(rows[rent]).toMatchObject({ collapsed: true, figures: [usd("500.00")] });
    expect(rows[rent + 1].key).toBe("Expenses:Office:Supplies");
    expect(collapsibleKeys(report)).toEqual(["section:Income", "Income:Sales", "Income:Services", "Income:Services:Consulting", "section:Expenses", "Expenses:Office", "Expenses:Office:Rent", "Expenses:Office:Supplies"]);
  });

  test("an account chosen: it and the accounts under it, from the top, with no sections or Net Income", () => {
    const rows = detailRows(report, "Expenses:Office", new Set());
    expect(rows.map((row) => row.key)).toEqual(["Expenses:Office", "Expenses:Office:Rent", rows[2].key, "Expenses:Office:Rent total", "Expenses:Office:Supplies", rows[5].key, "Expenses:Office:Supplies total", "Expenses:Office total"]);
    expect(rows[1]).toMatchObject({ depth: 1 });
    expect(findAccount(report, "Expenses:Nothing")).toBeNull();
    // One the report doesn't show: every account.
    expect(detailRows(report, "Expenses:Nothing", new Set())).toEqual(detailRows(report, null, new Set()));
  });
});

describe("lineBalance", () => {
  test("is the line's own currency's running total, matched by currency, not by place", () => {
    const euro = line("Expenses:Travel", "2026-01-01", "5", "0", [], { amount: { number: "5", currency: "EUR" }, periodBalance: [usd("20"), { number: "5", currency: "EUR" }] });
    expect(lineBalance(euro)).toEqual({ number: "5", currency: "EUR" });
    expect(lineBalance({ ...euro, periodBalance: [usd("20")] })).toBeNull();
  });
});
