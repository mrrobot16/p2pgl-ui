import { describe, expect, test } from "bun:test";

import { balanceSheetColumns, profitAndLossColumns, readStatementFilters, statementQuery } from "@/lib/reports/statement-columns";

const friday = new Date(2026, 10, 27, 15, 30);

function filters(query: string) {
  return readStatementFilters(new URLSearchParams(query), friday);
}

const FIRST_QUARTER = "reportPeriod=custom&from=2026-01-01&to=2026-03-31";

describe("the statements' filters in the address", () => {
  test("go back as they came, defaults left out", () => {
    for (const query of ["", `${FIRST_QUARTER}&displayColumnsBy=months`, "reportPeriod=last_year&compareTo=previous_year", `${FIRST_QUARTER}&displayColumnsBy=quarter&compareTo=previous_period`]) {
      expect(statementQuery(filters(query))).toBe(query);
    }
  });
});

describe("profitAndLossColumns", () => {
  test("one Total for the range, or everything when it's open", () => {
    expect(profitAndLossColumns(filters(FIRST_QUARTER))).toEqual({ columns: [{ from: "2026-01-01", to: "2026-03-31" }], labels: ["Total"], dateLine: "January 1-March 31, 2026", limitNote: null });
    expect(profitAndLossColumns(filters("reportPeriod=all_dates")).columns).toEqual([{ from: "0001-01-01", to: "9999-12-31" }]);
  });

  test("compared: the range, then the period before it", () => {
    expect(profitAndLossColumns(filters(`${FIRST_QUARTER}&compareTo=previous_year`))).toEqual({
      columns: [
        { from: "2026-01-01", to: "2026-03-31" },
        { from: "2025-01-01", to: "2025-03-31" }
      ],
      labels: ["January 1-March 31, 2026", "Previous Year"],
      dateLine: "January 1-March 31, 2026",
      compared: true,
      limitNote: null
    });
  });

  test("columns win over a comparison; with All dates there's nothing to compare", () => {
    expect(profitAndLossColumns(filters(`${FIRST_QUARTER}&displayColumnsBy=months&compareTo=previous_year`)).labels).toEqual(["Jan 2026", "Feb 2026", "Mar 2026", "Total"]);
    expect(profitAndLossColumns(filters("reportPeriod=all_dates&compareTo=previous_year")).labels).toEqual(["Total"]);
  });
});

describe("a range past the column limit", () => {
  const threeYearsByWeeks = "reportPeriod=custom&from=2024-01-01&to=2026-12-31&displayColumnsBy=weeks";

  test("the Profit and Loss asks for gl-node's 120 periods: 119 weeks, then the whole range", () => {
    const { columns, labels, limitNote } = profitAndLossColumns(filters(threeYearsByWeeks));
    expect(columns).toHaveLength(120);
    expect(columns.at(-1)).toEqual({ from: "2024-01-01", to: "2026-12-31" });
    expect(labels.at(-1)).toBe("Total");
    expect(limitNote).toBe("Showing the first 119 of 157 weeks. Total covers the whole range. Choose a shorter period to see every week.");
  });

  test("the Balance Sheet, with no Total, has the same limit", () => {
    const { columns, limitNote } = balanceSheetColumns(filters(threeYearsByWeeks));
    expect(columns).toHaveLength(119);
    expect(limitNote).toBe("Showing the first 119 of 157 weeks. Choose a shorter period to see every week.");
  });
});

describe("balanceSheetColumns", () => {
  test("as of the range's last day, or everything", () => {
    expect(balanceSheetColumns(filters(FIRST_QUARTER))).toEqual({ columns: [{ at: "2026-03-31" }], labels: ["Total"], dateLine: "As of March 31, 2026", limitNote: null });
    expect(balanceSheetColumns(filters("reportPeriod=all_dates"))).toEqual({ columns: [{ at: "9999-12-31" }], labels: ["Total"], dateLine: "All dates", limitNote: null });
  });

  test("compared: as of each period's last day", () => {
    expect(balanceSheetColumns(filters(`${FIRST_QUARTER}&compareTo=previous_period`))).toEqual({
      columns: [{ at: "2026-03-31" }, { at: "2025-12-31" }],
      labels: ["As of March 31, 2026", "As of December 31, 2025"],
      dateLine: "As of March 31, 2026",
      compared: true,
      limitNote: null
    });
  });

  test("by periods: as of each period's end, no Total", () => {
    expect(balanceSheetColumns(filters(`${FIRST_QUARTER}&displayColumnsBy=months`))).toEqual({
      columns: [{ at: "2026-01-31" }, { at: "2026-02-28" }, { at: "2026-03-31" }],
      labels: ["Jan 2026", "Feb 2026", "Mar 2026"],
      dateLine: "January 1-March 31, 2026",
      limitNote: null
    });
  });
});
