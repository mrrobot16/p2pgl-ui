import { describe, expect, test } from "bun:test";

import { ROLES, roleLabel, shownPeople, statusText, type Person } from "@/lib/people/people";

const person = (name: string, extra: Partial<Person> = {}): Person => ({ userId: `u_${name}`, name, role: "WRITE", expires: null, expired: false, ...extra });

describe("people", () => {
  test("the roles' names, in gl-node's order", () => {
    expect(ROLES.map((role) => [role.value, role.label])).toEqual([
      ["READ", "Read only"],
      ["WRITE", "Standard"],
      ["ADMIN", "Admin"]
    ]);
    expect(roleLabel("ADMIN")).toBe("Admin");
  });

  test("active, or expired past the key's last day", () => {
    expect(statusText(person("Ana"))).toBe("Active");
    expect(statusText(person("Ana", { expires: "2026-01-01", expired: true }))).toBe("Expired");
  });

  test("by name, any case; search narrows them", () => {
    const people = [person("zoe"), person("Ana"), person("Bruno")];
    expect(shownPeople(people, "").map((each) => each.name)).toEqual(["Ana", "Bruno", "zoe"]);
    expect(shownPeople(people, "BRU").map((each) => each.name)).toEqual(["Bruno"]);
  });
});
