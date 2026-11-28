import { describe, expect, test } from "bun:test";

import { formatDateRange, formatLongDate, isIsoDate } from "@/lib/reports/dates";

describe("formatDateRange", () => {
  test("a range within a year names the year once, as the old app", () => {
    expect(formatDateRange("2026-01-01", "2026-11-27")).toBe("January 1-November 27, 2026");
    expect(formatDateRange("2026-02-01", "2026-02-28")).toBe("February 1-February 28, 2026");
  });

  test("a range across years names both", () => {
    expect(formatDateRange("2025-12-01", "2026-01-31")).toBe("December 1, 2025-January 31, 2026");
  });

  test("open ends", () => {
    expect(formatDateRange(null, null)).toBe("All dates");
    expect(formatDateRange("2026-03-01", null)).toBe("From March 1, 2026");
    expect(formatDateRange(null, "2026-03-31")).toBe("Through March 31, 2026");
  });
});

describe("dates", () => {
  test("formatLongDate and isIsoDate", () => {
    expect(formatLongDate("2026-11-27")).toBe("November 27, 2026");
    expect(isIsoDate("2028-02-29")).toBe(true);
    expect(isIsoDate("2026-02-30")).toBe(false);
  });
});
