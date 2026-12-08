import { describe, expect, test } from "bun:test";

import { choiceParameter, joinParameters, pageParameter, readChoice, readPageIndex, textParameter } from "@/lib/navigation/list-address";

describe("the page in the address", () => {
  test("is counted from 1 there, and left out for the first", () => {
    expect(pageParameter(0)).toBe("");
    expect(pageParameter(2)).toBe("page=3");
    expect(readPageIndex(new URLSearchParams("page=3"))).toBe(2);
  });

  test("anything but a page number is the first page", () => {
    for (const query of ["", "page=0", "page=-2", "page=1.5", "page=many"]) expect(readPageIndex(new URLSearchParams(query))).toBe(0);
  });
});

describe("a typed filter in the address", () => {
  test("is encoded, and left out while empty", () => {
    expect(textParameter("search", "")).toBe("");
    expect(textParameter("search", "rent & co")).toBe("search=rent%20%26%20co");
    expect(new URLSearchParams(textParameter("search", "rent & co")).get("search")).toBe("rent & co");
  });
});

describe("a choice in the address", () => {
  test("is read only when it's allowed, and left out at its default", () => {
    const tabs = ["pending", "posted", "excluded"] as const;
    expect(readChoice(new URLSearchParams("tab=posted"), "tab", tabs, "pending")).toBe("posted");
    expect(readChoice(new URLSearchParams("tab=other"), "tab", tabs, "pending")).toBe("pending");
    expect(choiceParameter("tab", "pending", "pending")).toBe("");
    expect(choiceParameter("tab", "posted", "pending")).toBe("tab=posted");
  });
});

describe("joinParameters", () => {
  test("leaves the empty parts out", () => {
    expect(joinParameters("account=A", "", "page=2")).toBe("account=A&page=2");
    expect(joinParameters("", "")).toBe("");
  });
});
