import { describe, expect, test } from "bun:test";

import { MAXIMUM_PERIOD_COLUMNS, columnPeriods, columnsByQuery, joinQuery, readColumnsBy } from "@/lib/reports/report-columns";

describe("columnPeriods", () => {
  test("months across a range, clipped at both edges", () => {
    expect(columnPeriods({ from: "2026-01-15", to: "2026-03-10" }, "months")).toEqual([
      { from: "2026-01-15", to: "2026-01-31", label: "Jan 2026" },
      { from: "2026-02-01", to: "2026-02-28", label: "Feb 2026" },
      { from: "2026-03-01", to: "2026-03-10", label: "Mar 2026" }
    ]);
  });

  test("weeks run seven days from the range's first day", () => {
    expect(columnPeriods({ from: "2026-11-03", to: "2026-11-20" }, "weeks")).toEqual([
      { from: "2026-11-03", to: "2026-11-09", label: "Nov 3" },
      { from: "2026-11-10", to: "2026-11-16", label: "Nov 10" },
      { from: "2026-11-17", to: "2026-11-20", label: "Nov 17" }
    ]);
  });

  test("quarters and years follow the calendar, leap years included", () => {
    expect(columnPeriods({ from: "2028-02-10", to: "2028-07-01" }, "quarter")).toEqual([
      { from: "2028-02-10", to: "2028-03-31", label: "Q1 2028" },
      { from: "2028-04-01", to: "2028-06-30", label: "Q2 2028" },
      { from: "2028-07-01", to: "2028-07-01", label: "Q3 2028" }
    ]);
    expect(columnPeriods({ from: "2025-06-01", to: "2026-02-28" }, "years").map((period) => period.label)).toEqual(["2025", "2026"]);
  });

  test("never more than the cap", () => {
    const periods = columnPeriods({ from: "2020-01-01", to: "2026-12-31" }, "months");
    expect(periods).toHaveLength(MAXIMUM_PERIOD_COLUMNS);
    expect(periods.at(-1)).toEqual({ from: "2024-12-01", to: "2024-12-31", label: "Dec 2024" });
  });

  test("none for Total only, an open range, or one that ends before it starts", () => {
    expect(columnPeriods({ from: "2026-01-01", to: "2026-12-31" }, "total_only")).toEqual([]);
    expect(columnPeriods({ from: null, to: "2026-12-31" }, "months")).toEqual([]);
    expect(columnPeriods({ from: "2026-12-31", to: "2026-01-01" }, "months")).toEqual([]);
  });
});

describe("display columns by, in the address", () => {
  test("goes back as it came; the default and unknown values are left out", () => {
    expect(columnsByQuery(readColumnsBy(new URLSearchParams("displayColumnsBy=months")))).toBe("displayColumnsBy=months");
    expect(columnsByQuery(readColumnsBy(new URLSearchParams("displayColumnsBy=customer")))).toBe("");
    expect(joinQuery("reportPeriod=all_dates", "", "displayColumnsBy=years")).toBe("reportPeriod=all_dates&displayColumnsBy=years");
  });
});
