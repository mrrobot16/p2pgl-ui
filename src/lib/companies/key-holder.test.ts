import { describe, expect, test } from "bun:test";

import { allows, expiryLine, holderName, holderRoleName, initials, isKeyHolder, keyHolderFrom, type KeyHolder } from "@/lib/companies/key-holder";

const ADMIN: KeyHolder = { role: "ADMIN", userId: "user-1", name: "Olive Operator", expires: null, allowedFields: ["accessList", "journal"], label: null, fiscalYearStart: null };

describe("keyHolderFrom", () => {
  test("keeps what me says, with absent values as null", () => {
    const holder = keyHolderFrom({ ledger: "acme", role: "OPERATOR", allowedFields: ["health"] } as never);
    expect(holder).toEqual({ role: "OPERATOR", userId: null, name: null, expires: null, allowedFields: ["health"], label: null, fiscalYearStart: null });
  });
});

describe("isKeyHolder", () => {
  test("accepts a key holder read back from storage", () => {
    expect(isKeyHolder(JSON.parse(JSON.stringify(ADMIN)))).toBe(true);
  });

  test("refuses anything else", () => {
    expect(isKeyHolder(null)).toBe(false);
    expect(isKeyHolder({ ...ADMIN, role: "OWNER" })).toBe(false);
    expect(isKeyHolder({ ...ADMIN, allowedFields: "journal" })).toBe(false);
    expect(isKeyHolder({ ...ADMIN, name: 7 })).toBe(false);
  });
});

describe("the account menu's words", () => {
  test("the person's name, or Operator for the node's key", () => {
    expect(holderName(ADMIN)).toBe("Olive Operator");
    expect(holderName({ ...ADMIN, role: "OPERATOR", name: null, userId: null })).toBe("Operator");
  });

  test("initials from the first two words", () => {
    expect(initials("Olive Operator")).toBe("OO");
    expect(initials("  carla  ")).toBe("C");
    expect(initials("Ana María de la Cruz")).toBe("AM");
    expect(initials("")).toBe("?");
  });

  test("role names as Manage users says them", () => {
    expect(["READ", "WRITE", "ADMIN", "OPERATOR"].map((role) => holderRoleName(role as KeyHolder["role"]))).toEqual(["Read only", "Standard", "Admin", "Operator"]);
  });

  test("the key's last day, in UTC, or nothing", () => {
    expect(expiryLine("2026-12-31")).toBe("Key works until Dec 31, 2026");
    expect(expiryLine("2027-01-01")).toBe("Key works until Jan 1, 2027");
    expect(expiryLine(null)).toBeNull();
    expect(expiryLine("someday")).toBeNull();
  });
});

describe("allows", () => {
  test("only what allowedFields lists, and nothing before me answers", () => {
    expect(allows(ADMIN, "journal")).toBe(true);
    expect(allows(ADMIN, "appendTransaction")).toBe(false);
    expect(allows(null, "journal")).toBe(false);
  });
});
