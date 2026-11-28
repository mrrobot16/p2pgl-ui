import { describe, expect, test } from "bun:test";

import { addAmounts, negateAmounts } from "@/lib/money/amounts";
import { profitAndLossReport } from "@/lib/reports/profit-and-loss";

const usd = (number: string) => ({ number, currency: "USD" });
const balance = (account: string, number: string) => ({ account, balances: [usd(number)] });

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
    const report = profitAndLossReport([answer]);
    expect(report.income.nodes.map((node) => node.name)).toEqual(["Income:Sales", "Income:Services"]);
    expect(report.income.total).toEqual([[usd("-550.5")]]);
    expect(report.expenses.nodes.map((node) => node.name)).toEqual(["Expenses:Office"]);
    expect(report.expenses.total).toEqual([[usd("540.25")]]);
  });

  test("Net Income is gl-node's net, and equals Total for Income less Total for Expenses (display signs)", () => {
    const report = profitAndLossReport([answer]);
    expect(report.net).toEqual([[usd("10.25")]]);
    expect(addAmounts(negateAmounts(report.income.total[0]), negateAmounts(report.expenses.total[0]))).toEqual([usd("10.25")]);
  });

  test("a range with nothing in it still has both sections, with nothing in them", () => {
    const report = profitAndLossReport([{ from: "2025-01-01", to: "2025-12-31", exact: true, income: [], expenses: [], net: [] }]);
    expect([report.income.root, report.expenses.root]).toEqual(["Income", "Expenses"]);
    expect(report.income.nodes).toEqual([]);
    expect(report.net).toEqual([[]]);
  });

  test("shows the totals it adds up only when gl-node says the report is exact", () => {
    expect(profitAndLossReport([answer]).showAddedTotals).toBe(true);
    expect(profitAndLossReport([{ ...answer, exact: false }]).showAddedTotals).toBe(false);
  });

  test("columns: each is its own answer, an account missing from one has nothing there, and each column adds up its own", () => {
    const january = { from: "2026-01-01", to: "2026-01-31", exact: true, income: [], expenses: [balance("Expenses:Office:Rent", "500.00")], net: [usd("-500.00")] };
    const february = { from: "2026-02-01", to: "2026-02-28", exact: true, income: [balance("Income:Sales", "-250.50")], expenses: [balance("Expenses:Office:Rent", "500.00")], net: [usd("-249.50")] };
    const report = profitAndLossReport([january, february]);
    expect(report.income.nodes[0].own).toEqual([[], [usd("-250.50")]]);
    expect(report.income.total).toEqual([[], [usd("-250.5")]]);
    expect(report.expenses.total).toEqual([[usd("500")], [usd("500")]]);
    expect(report.net).toEqual([[usd("-500.00")], [usd("-249.50")]]);
    expect(profitAndLossReport([january, { ...february, exact: false }]).showAddedTotals).toBe(false);
  });
});
