import { describe, expect, test } from "bun:test";

import { CLOSE_MARGIN_BYTES, FIRST_LOAD_BUDGET_BYTES, budgetStatus } from "@scripts/check-bundle-budget";

describe("a page's standing against the first-load budget", () => {
  test("over the budget fails; less than 1 KB left is close; more room is ok", () => {
    expect(budgetStatus(FIRST_LOAD_BUDGET_BYTES + 1)).toBe("over");
    expect(budgetStatus(FIRST_LOAD_BUDGET_BYTES)).toBe("close");
    expect(budgetStatus(FIRST_LOAD_BUDGET_BYTES - CLOSE_MARGIN_BYTES + 1)).toBe("close");
    expect(budgetStatus(FIRST_LOAD_BUDGET_BYTES - CLOSE_MARGIN_BYTES)).toBe("ok");
  });
});
