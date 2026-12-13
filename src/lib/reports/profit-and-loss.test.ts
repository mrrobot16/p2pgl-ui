import { describe, expect, test } from "bun:test";

import { profitAndLossReport } from "@/lib/reports/profit-and-loss";
import { NO_NAMES } from "@/lib/accounts/account-display";

const usd = (number: string) => ({ number, currency: "USD" });
const balance = (account: string, number: string) => ({ account, balances: [usd(number)] });

const NO_TYPES = new Map<string, string>();

// gl-node's answer for the small company's 2026 (stored signs: income negative).
const answer = {
  from: "2026-01-01",
  to: "2026-12-31",
  exact: true,
  income: [balance("Income:Sales", "-250.50"), balance("Income:Services:Consulting", "-300.00")],
  expenses: [balance("Expenses:Office:Rent", "500.00"), balance("Expenses:Office:Supplies", "40.25")],
  net: [usd("10.25")]
};

describe("profitAndLossReport", () => {
  test("nests income and expenses by their parts and adds each section up", () => {
    const report = profitAndLossReport([answer], NO_TYPES, NO_NAMES);
    expect(report.sections.get("income")?.nodes.map((node) => node.name)).toEqual(["Income:Sales", "Income:Services"]);
    expect(report.sections.get("income")?.total).toEqual([[usd("-550.5")]]);
    expect(report.sections.get("expenses")?.nodes.map((node) => node.name)).toEqual(["Expenses:Office"]);
    expect(report.sections.get("expenses")?.total).toEqual([[usd("540.25")]]);
  });

  test("Net Income is gl-node's net, and equals Total for Income less Total for Expenses (display signs)", () => {
    const report = profitAndLossReport([answer], NO_TYPES, NO_NAMES);
    expect(report.net).toEqual([[usd("10.25")]]);
    expect(report.netOperatingIncome).toEqual([[usd("10.25")]]);
    expect(report.netOtherIncome).toBeNull();
  });

  test("a range with nothing in it still has both sections, with nothing in them", () => {
    const report = profitAndLossReport([{ from: "2025-01-01", to: "2025-12-31", exact: true, income: [], expenses: [], net: [] }], NO_TYPES, NO_NAMES);
    expect([...report.sections.keys()]).toEqual(["income", "expenses"]);
    expect(report.sections.get("income")?.nodes).toEqual([]);
    expect(report.net).toEqual([[]]);
  });

  test("shows the totals it adds up only when gl-node says the report is exact", () => {
    expect(profitAndLossReport([answer], NO_TYPES, NO_NAMES).showAddedTotals).toBe(true);
    expect(profitAndLossReport([{ ...answer, exact: false }], NO_TYPES, NO_NAMES).showAddedTotals).toBe(false);
  });

  test("columns: each is its own answer, an account missing from one has nothing there, and each column adds up its own", () => {
    const january = { from: "2026-01-01", to: "2026-01-31", exact: true, income: [], expenses: [balance("Expenses:Office:Rent", "500.00")], net: [usd("-500.00")] };
    const february = { from: "2026-02-01", to: "2026-02-28", exact: true, income: [balance("Income:Sales", "-250.50")], expenses: [balance("Expenses:Office:Rent", "500.00")], net: [usd("-249.50")] };
    const report = profitAndLossReport([january, february], NO_TYPES, NO_NAMES);
    expect(report.sections.get("income")?.nodes[0].own).toEqual([[], [usd("-250.50")]]);
    expect(report.sections.get("income")?.total).toEqual([[], [usd("-250.5")]]);
    expect(report.sections.get("expenses")?.total).toEqual([[usd("500")], [usd("500")]]);
    expect(report.net).toEqual([[usd("-500.00")], [usd("-249.50")]]);
    expect(profitAndLossReport([january, { ...february, exact: false }], NO_TYPES, NO_NAMES).showAddedTotals).toBe(false);
  });

  test("QuickBooks' sections: each with a figure in some column, and the rows between them per column and currency", () => {
    const types = new Map([
      ["Income:Interest", "other-income"],
      ["Expenses:Materials", "cost-of-goods-sold"],
      ["Expenses:Fines", "other-expense"],
      // Doesn't fit an expense: stays in Expenses.
      ["Expenses:Rent", "other-income"]
    ]);
    const euro = { number: "-5", currency: "EUR" };
    const first = { from: "2026-01-01", to: "2026-01-31", exact: true, income: [{ account: "Income:Sales", balances: [usd("-100"), euro] }], expenses: [balance("Expenses:Materials", "30"), balance("Expenses:Rent", "20")], net: [usd("50")] };
    const second = { from: "2026-02-01", to: "2026-02-28", exact: true, income: [balance("Income:Interest", "-9")], expenses: [balance("Expenses:Fines", "4"), balance("Expenses:Rent", "20")], net: [usd("-15")] };
    const report = profitAndLossReport([first, second], types, NO_NAMES);
    expect([...report.sections.values()].map((section) => [section.label, section.nodes.map((node) => node.label)])).toEqual([
      ["Income", ["Sales"]],
      ["Cost of Goods Sold", ["Materials"]],
      ["Expenses", ["Rent"]],
      ["Other Income", ["Interest"]],
      ["Other Expenses", ["Fines"]]
    ]);
    const inOrder = (columns: readonly (readonly { number: string; currency: string }[])[] | null) => columns?.map((column) => column.map((amount) => `${amount.number} ${amount.currency}`).sort());
    expect(inOrder(report.grossProfit)).toEqual([["5 EUR", "70 USD"], []]);
    expect(inOrder(report.netOperatingIncome)).toEqual([["5 EUR", "50 USD"], ["-20 USD"]]);
    expect(inOrder(report.netOtherIncome)).toEqual([[], ["5 USD"]]);
    // Only the first column: no other income or expenses, so no Net Other Income.
    expect(profitAndLossReport([first], types, NO_NAMES).netOtherIncome).toBeNull();
  });
});
