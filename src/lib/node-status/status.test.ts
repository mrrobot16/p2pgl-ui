import { describe, expect, test } from "bun:test";

import { assertionsLine, quarantineLine, statusWord, structureLine, truncatedLine, unreadableLine } from "@/lib/node-status/status";

describe("node status", () => {
  test("gl-node's status word", () => {
    expect(statusWord("ok")).toBe("OK");
    expect(statusWord("degraded")).toBe("degraded");
  });

  test("the structure: checks out, or how many problems, counting those gl-node didn't list", () => {
    expect(structureLine({ ok: true, nodesChecked: 1234, errors: [], truncated: 0 })).toBe("The books check out: 1,234 records checked.");
    expect(structureLine({ ok: true, nodesChecked: 1, errors: [], truncated: 0 })).toBe("The books check out: 1 record checked.");
    expect(structureLine({ ok: false, nodesChecked: 9, errors: ["a", "b"], truncated: 1000 })).toBe("1,002 problems found");
    expect([truncatedLine(0), truncatedLine(1000)]).toEqual([null, "1,000 more not listed"]);
  });

  test("assertions, quarantine and unreadable blocks", () => {
    expect(assertionsLine({ evaluated: 2, passed: 1 })).toBe("Balance assertions: 1 of 2 hold");
    expect([quarantineLine(0), quarantineLine(1), quarantineLine(3)]).toEqual([null, "Quarantined: 1 record held aside, not in the books", "Quarantined: 3 records held aside, not in the books"]);
    expect([unreadableLine(0), unreadableLine(2)]).toEqual([null, "Unreadable blocks: 2"]);
  });
});
