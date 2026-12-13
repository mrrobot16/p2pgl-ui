import { describe, expect, test } from "bun:test";

import { changeFrom, periodFigures } from "@/lib/home/period-figures";
import { NO_NAMES } from "@/lib/accounts/account-display";

test("a change is in whole percents, of the compared figure's size", () => {
  expect(changeFrom("150", "100")).toEqual({ direction: "up", percent: "50%" });
  expect(changeFrom("99", "300")).toEqual({ direction: "down", percent: "67%" });
  expect(changeFrom("50", "-100")).toEqual({ direction: "up", percent: "150%" });
  expect(changeFrom("100.10", "100")).toEqual({ direction: "up", percent: "<1%" });
  expect(changeFrom("2500", "1.00")).toEqual({ direction: "up", percent: "249,900%" });
  expect(changeFrom("100.00", "100")).toEqual({ direction: "none", percent: "0%" });
  expect(changeFrom("100", "0.00")).toBeNull();
});

const row = (account: string, number: string, currency = "USD") => ({ account, balances: [{ number, currency }] });

describe("periodFigures", () => {
  const statement = {
    exact: true,
    income: [row("Income:Sales", "-1000.10"), row("Income:Interest", "-0.20"), row("Income:Export", "-70", "EUR")],
    expenses: [
      row("Expenses:Rent", "300"),
      row("Expenses:Office:Paper", "0.10"),
      row("Expenses:Office:Ink", "0.20"),
      row("Expenses:Travel", "50"),
      row("Expenses:Meals", "40"),
      row("Expenses:Legal", "30"),
      row("Expenses:Post", "0.05"),
      row("Expenses:Refunded", "-5"),
      row("Expenses:Customs", "9", "EUR")
    ],
    net: [
      { number: "584.95", currency: "USD" },
      { number: "61", currency: "EUR" }
    ]
  };

  test("gl-node's net, exact sums, and the five largest top-level accounts with the rest as Other", () => {
    const figures = periodFigures(statement, "USD", NO_NAMES);
    expect(figures.net).toBe("584.95");
    expect(figures.sums?.income).toBe("1000.3");
    expect(figures.sums?.expenses).toBe("415.35");
    expect(figures.sums?.slices).toEqual([
      { key: "Expenses:Rent", label: "Rent", number: "300" },
      { key: "Expenses:Travel", label: "Travel", number: "50" },
      { key: "Expenses:Meals", label: "Meals", number: "40" },
      { key: "Expenses:Legal", label: "Legal", number: "30" },
      { key: "Expenses:Office", label: "Office", number: "0.3" },
      { key: "other", label: "Other", number: "-4.95" }
    ]);
  });

  test("one currency at a time, with no Other when nothing is left", () => {
    expect(periodFigures(statement, "EUR", NO_NAMES)).toEqual({ net: "61", sums: { income: "70", expenses: "9", slices: [{ key: "Expenses:Customs", label: "Customs", number: "9" }] }, empty: false });
    expect(periodFigures(statement, "GBP", NO_NAMES).empty).toBe(true);
  });

  test("a rounded answer keeps only gl-node's own net", () => {
    expect(periodFigures({ ...statement, exact: false }, "USD", NO_NAMES)).toEqual({ net: "584.95", sums: null, empty: false });
  });
});
