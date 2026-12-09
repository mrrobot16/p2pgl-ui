import { describe, expect, test } from "bun:test";

import { STANDARD_PARTS, moved, readSettings, settingsStorageKey, standardSettings } from "@/lib/home/home-settings";

const TODAY = new Date(2026, 11, 8);

describe("readSettings", () => {
  test("nothing kept, or nothing readable, is Home as it starts", () => {
    expect(readSettings(null, TODAY)).toEqual(standardSettings(TODAY));
    for (const text of ["not json", "null", "[]", '"text"', '{"parts":4,"period":7,"compareTo":"else","compareDates":[],"currency":3}']) expect(readSettings(text, TODAY)).toEqual(standardSettings(TODAY));
    expect(standardSettings(TODAY).period).toEqual({ period: "this_year_to_date", range: { from: "2026-01-01", to: "2026-12-08" } });
  });

  test("what was kept comes back", () => {
    const [shortcuts, actions, glance] = STANDARD_PARTS;
    const kept = {
      ...standardSettings(TODAY),
      parts: [glance, { ...shortcuts, shown: false }, { ...actions, items: [...actions.items].reverse().map((item) => ({ ...item, shown: item.key !== "check" })) }],
      period: { period: "custom" as const, range: { from: "2026-02-01", to: null } },
      compareTo: "custom" as const,
      compareDates: { from: "2025-02-01", to: "2025-03-31" },
      currency: "EUR"
    };
    expect(readSettings(JSON.stringify(kept), TODAY)).toEqual(kept);
  });

  test("a preset's days are today's, not the day it was chosen", () => {
    const kept = JSON.stringify({ period: { period: "today", range: { from: "2020-01-01", to: "2020-01-01" } } });
    expect(readSettings(kept, TODAY).period).toEqual({ period: "today", range: { from: "2026-12-08", to: "2026-12-08" } });
  });

  test("unknown and repeated entries are ignored, and ones added since go at the end", () => {
    const kept = JSON.stringify({
      parts: [
        { key: "glance", shown: true, items: [{ key: "cash-flow", shown: false }, { key: "check" }, { key: "weather" }, { key: "cash-flow", shown: true }] },
        { key: "feed", shown: true }
      ]
    });
    const parts = readSettings(kept, TODAY).parts;
    expect(parts.map((part) => part.key)).toEqual(["glance", "shortcuts", "create-actions"]);
    expect(parts[0].items).toEqual([
      { key: "cash-flow", shown: false },
      { key: "profit-and-loss", shown: true },
      { key: "expenses", shown: true },
      { key: "bank-accounts", shown: true }
    ]);
  });
});

test("settings are kept per company and person", () => {
  expect(settingsStorageKey("http://node|books", "ana")).toBe("newgl:home:http://node|books:ana");
  expect(settingsStorageKey("http://node|books", null)).toBe("newgl:home:http://node|books:operator");
});

describe("moved", () => {
  const entries = [{ key: "one" }, { key: "two" }, { key: "three" }];
  const order = (list: readonly { key: string }[]) => list.map((entry) => entry.key).join(" ");
  const all = () => true;

  test("one place up or down, and never past an end", () => {
    expect(order(moved(entries, "one", 1, all))).toBe("two one three");
    expect(order(moved(entries, "three", -1, all))).toBe("one three two");
    expect(order(moved(entries, "one", -1, all))).toBe("one two three");
    expect(order(moved(entries, "three", 1, all))).toBe("one two three");
  });

  test("steps over what isn't listed", () => {
    const listed = (entry: { key: string }) => entry.key !== "two";
    expect(order(moved(entries, "one", 1, listed))).toBe("two three one");
    expect(order(moved(entries, "three", -1, listed))).toBe("three one two");
  });
});
