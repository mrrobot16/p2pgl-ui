import { describe, expect, test } from "bun:test";

import { compareRange, compareToQuery, readCompareTo } from "@/lib/reports/report-compare";

const february = { from: "2026-02-01", to: "2026-02-28" };

describe("compareRange", () => {
  test("previous year: the same days a year earlier, February 29 kept in February", () => {
    expect(compareRange(february, "previous_year")).toEqual({ from: "2025-02-01", to: "2025-02-28", label: "Previous Year" });
    expect(compareRange({ from: "2028-02-01", to: "2028-02-29" }, "previous_year")).toEqual({ from: "2027-02-01", to: "2027-02-28", label: "Previous Year" });
  });

  test("previous period: as many days, ending the day before", () => {
    expect(compareRange(february, "previous_period")).toEqual({ from: "2026-01-04", to: "2026-01-31", label: "Previous Period" });
    expect(compareRange({ from: "2026-01-01", to: "2026-03-31" }, "previous_period")).toEqual({ from: "2025-10-03", to: "2025-12-31", label: "Previous Period" });
  });

  test("year-to-date and the year before's", () => {
    expect(compareRange(february, "year_to_date")).toEqual({ from: "2026-01-01", to: "2026-02-28", label: "Year-to-Date" });
    expect(compareRange(february, "previous_year_to_date")).toEqual({ from: "2025-01-01", to: "2025-02-28", label: "Prior Year-to-Date" });
  });

  test("none for Select Period, or a range open at either end", () => {
    expect(compareRange(february, "none")).toBeNull();
    expect(compareRange({ from: null, to: "2026-02-28" }, "previous_year")).toBeNull();
    expect(compareRange({ from: "2026-02-01", to: null }, "previous_period")).toBeNull();
  });
});

describe("compare to, in the address", () => {
  test("goes back as it came; the default and the inert choices are left out", () => {
    expect(compareToQuery(readCompareTo(new URLSearchParams("compareTo=previous_year")))).toBe("compareTo=previous_year");
    expect(compareToQuery(readCompareTo(new URLSearchParams("compareTo=percent_row")))).toBe("");
    expect(compareToQuery(readCompareTo(new URLSearchParams("")))).toBe("");
  });
});
