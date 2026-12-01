import { describe, expect, test } from "bun:test";

import { daysIn, fiscalYearStartText, fiscalYearStartValue, readFiscalYearStart, withMonth } from "@/lib/company/fiscal-year";

describe("the fiscal year start", () => {
  test("read from gl-node's MM-DD, and written back", () => {
    expect(readFiscalYearStart("04-06")).toEqual({ month: 4, day: 6 });
    expect(fiscalYearStartValue({ month: 4, day: 6 })).toBe("04-06");
    expect(fiscalYearStartText({ month: 1, day: 1 })).toBe("January 1");
  });

  test("none, or anything not a day every year has, reads as none", () => {
    expect(readFiscalYearStart(null)).toBeNull();
    expect(readFiscalYearStart("02-29")).toBeNull();
    expect(readFiscalYearStart("13-01")).toBeNull();
    expect(readFiscalYearStart("4-6")).toBeNull();
  });

  test("days run to the month's last, February to 28; a new month keeps the day within it", () => {
    expect([daysIn(1), daysIn(2), daysIn(4)]).toEqual([31, 28, 30]);
    expect(withMonth({ month: 3, day: 31 }, 4)).toEqual({ month: 4, day: 30 });
    expect(withMonth({ month: 3, day: 15 }, 2)).toEqual({ month: 2, day: 15 });
  });
});
