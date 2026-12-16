import { expect, test } from "bun:test";

import { NO_FIGURES, PROJECT_PERIOD_CHOICES, projectFigures, projectReportAddress } from "@/lib/projects/project-figures";
import { periodQuery, readPeriodFilter } from "@/lib/reports/report-period";

const usd = (number: string) => ({ number, currency: "USD" });
const eur = (number: string) => ({ number, currency: "EUR" });
const rows = (...balances: { number: string; currency: string }[][]) => balances.map((each) => ({ balances: each }));

test("projectFigures: income and expenses add up the project's rows, each currency on its own, as shown; profit is gl-node's net", () => {
  const figures = projectFigures([
    { value: "kitchen-remodel", exact: true, income: rows([usd("-5000.00")], [usd("-0.10"), eur("-40.00")]), expenses: rows([usd("812.40")], [usd("1000.00")]), net: [usd("3187.70"), eur("40.00")] },
    { value: "garage", exact: true, income: [], expenses: rows([usd("90.00")]), net: [usd("-90.00")] },
    { value: null, exact: true, income: rows([usd("-2.50")]), expenses: [], net: [usd("2.50")] }
  ]);
  expect(figures.get("kitchen-remodel")).toEqual({ income: [usd("5000.1"), eur("40")], expenses: [usd("1812.4")], profit: [usd("3187.70"), eur("40.00")] });
  expect(figures.get("garage")).toEqual({ income: [], expenses: [usd("90")], profit: [usd("-90.00")] });
  // The lines without a project aren't a row of the page.
  expect([...figures.keys()]).toEqual(["kitchen-remodel", "garage"]);
  expect(NO_FIGURES).toEqual({ income: [], expenses: [], profit: [] });
});

test("projectFigures: where gl-node rounded, the sums are left out and its net stays", () => {
  const figures = projectFigures([{ value: "garage", exact: false, income: rows([usd("-10.00")]), expenses: rows([usd("3.33")]), net: [usd("6.67")] }]);
  expect(figures.get("garage")).toEqual({ income: null, expenses: null, profit: [usd("6.67")] });
});

test("the page's period starts on All dates, and a project's name leads to the report on it for the same period", () => {
  const today = new Date(2026, 11, 16);
  const allDates = readPeriodFilter(new URLSearchParams(""), today, PROJECT_PERIOD_CHOICES);
  expect(allDates).toEqual({ period: "all_dates", range: { from: null, to: null } });
  expect(periodQuery(allDates, PROJECT_PERIOD_CHOICES)).toBe("");
  // The report starts on another period, so All dates is named.
  expect(projectReportAddress("kitchen-remodel", allDates)).toBe("/app/reports/by-project?reportPeriod=all_dates&project=kitchen-remodel");
  const custom = readPeriodFilter(new URLSearchParams("reportPeriod=custom&from=2026-01-01&to=2026-03-31"), today, PROJECT_PERIOD_CHOICES);
  expect(projectReportAddress("café & bar", custom)).toBe("/app/reports/by-project?reportPeriod=custom&from=2026-01-01&to=2026-03-31&project=caf%C3%A9+%26+bar");
  const yearToDate = readPeriodFilter(new URLSearchParams("reportPeriod=this_year_to_date"), today, PROJECT_PERIOD_CHOICES);
  expect(projectReportAddress("garage", yearToDate)).toBe("/app/reports/by-project?project=garage");
});
