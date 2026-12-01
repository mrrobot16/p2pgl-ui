import { describe, expect, test } from "bun:test";

import { formatAmount } from "@/lib/money/format-amount";
import { changeFigures, figuresWithChange } from "@/lib/reports/change-columns";

const usd = (number: string) => ({ number, currency: "USD" });
const eur = (number: string) => ({ number, currency: "EUR" });

describe("changeFigures", () => {
  test("the range less the compared figure, and that over the compared one's size", () => {
    expect(changeFigures([usd("120")], [usd("100")])).toEqual({ change: [usd("20")], percent: [{ number: "20.0", currency: "%USD" }] });
    // Income is stored negative: growing from 100 to 120 is a stored -20, -20% (shown +20%).
    expect(changeFigures([usd("-120")], [usd("-100")])).toEqual({ change: [usd("-20")], percent: [{ number: "-20.0", currency: "%USD" }] });
  });

  test("to one decimal, exactly", () => {
    expect(changeFigures([usd("0.10")], [usd("0.30")]).percent).toEqual([{ number: "-66.7", currency: "%USD" }]);
    expect(changeFigures([usd("1000000000000.01")], [usd("1000000000000.00")]).change).toEqual([usd("0.01")]);
  });

  test("against a zero base: 0 when both are zero, else 100 the way it moved", () => {
    expect(changeFigures([usd("0")], [usd("0")]).percent).toEqual([{ number: "0.0", currency: "%USD" }]);
    expect(changeFigures([usd("50")], []).percent).toEqual([{ number: "100.0", currency: "%USD" }]);
    expect(changeFigures([usd("-50")], [usd("0")]).percent).toEqual([{ number: "-100.0", currency: "%USD" }]);
  });

  test("each currency on its own; one in a single column counts 0 in the other", () => {
    expect(changeFigures([usd("10"), eur("5")], [usd("4")])).toEqual({
      change: [usd("6"), eur("5")],
      percent: [
        { number: "150.0", currency: "%USD" },
        { number: "100.0", currency: "%EUR" }
      ]
    });
  });
});

describe("figuresWithChange", () => {
  test("adds the two columns, or leaves them empty for a rounded answer or a row with no figures", () => {
    expect(figuresWithChange([[usd("3")], [usd("1")]], true)).toEqual([[usd("3")], [usd("1")], [usd("2")], [{ number: "200.0", currency: "%USD" }]]);
    expect(figuresWithChange([[usd("3")], [usd("1")]], false)).toEqual([[usd("3")], [usd("1")], [], []]);
    expect(figuresWithChange([[], []], true)).toEqual([[], [], [], []]);
  });

  test("a percentage is written with one decimal and a percent sign", () => {
    expect(formatAmount({ number: "1234.5", currency: "%USD" })).toBe("1,234.5%");
    expect(formatAmount({ number: "-20.0", currency: "%USD" })).toBe("-20.0%");
    // A sign flipped for display writes `20`, not `20.0`.
    expect(formatAmount({ number: "20", currency: "%USD" })).toBe("20.0%");
  });
});
