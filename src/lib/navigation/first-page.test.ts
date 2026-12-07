import { describe, expect, test } from "bun:test";

import { openedOn } from "@/lib/navigation/first-page";

describe("whether the tab opened on a page", () => {
  test("loaded at the form's address (with a query, a trailing slash or the export's .html): it opened there", () => {
    expect(openedOn("http://localhost:3000/app/journal", "/app/journal")).toBe(true);
    expect(openedOn("http://localhost:3000/app/journal?copy=1", "/app/journal")).toBe(true);
    expect(openedOn("http://localhost:3000/app/journal/", "/app/journal")).toBe(true);
    expect(openedOn("http://localhost:3000/app/journal.html", "/app/journal")).toBe(true);
  });

  test("loaded at another page of the app and moved to the form inside it: a page of the app is behind", () => {
    expect(openedOn("http://localhost:3000/app/transactions", "/app/journal")).toBe(false);
    expect(openedOn("http://localhost:3000/", "/app/journal")).toBe(false);
  });
});
