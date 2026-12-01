import { describe, expect, test } from "bun:test";

import { attemptFor, entryReference, journalEntryMetadata, nextReference, reversalReference, withEntryId } from "@/lib/transactions/entry-metadata";

const entry = (narration: string) => ({ date: "2026-03-31", narration, metadata: journalEntryMetadata("7"), postings: [] });

describe("an entry's keys", () => {
  test("its type, and its number only when one is typed, trimmed", () => {
    expect(journalEntryMetadata(" 7 ")).toEqual([
      { key: "ui-type", value: "journal" },
      { key: "ui-ref", value: "7" }
    ]);
    expect(journalEntryMetadata("  ")).toEqual([{ key: "ui-type", value: "journal" }]);
  });

  test("its ui-id goes first, on the entry as sent", () => {
    expect(withEntryId(entry("Rent"), "an-id").metadata).toEqual([
      { key: "ui-id", value: "an-id" },
      { key: "ui-type", value: "journal" },
      { key: "ui-ref", value: "7" }
    ]);
  });

  test("its number read back, or nothing", () => {
    expect(entryReference([{ key: "entered-by", value: "user" }, { key: "ui-ref", value: "7" }])).toBe("7");
    expect(entryReference([{ key: "entered-by", value: "user" }])).toBe("");
    expect(entryReference(null)).toBe("");
  });
});

describe("numbers", () => {
  test("the next one after a whole number, keeping its width; blank after anything else", () => {
    expect(["7", "007", "099", "9", "A-7", "", "7.5"].map(nextReference)).toEqual(["8", "008", "100", "10", "", "", ""]);
  });

  test("a reversal's is the entry's with -R; none without one", () => {
    expect(reversalReference("7")).toBe("7-R");
    expect(reversalReference(" ")).toBe("");
  });
});

describe("attemptFor", () => {
  let count = 0;
  const newId = () => `id-${(count += 1)}`;

  test("a first try gets a new ui-id", () => {
    expect(attemptFor(entry("Rent"), null, newId).id).toBe("id-1");
  });

  test("the same entry again keeps it: a retry, which gl-node answers alreadyExisted if the first got through", () => {
    const first = attemptFor(entry("Rent"), null, newId);
    expect(attemptFor(entry("Rent"), first, newId)).toBe(first);
  });

  test("anything changed gets a new one, so no two entries share it", () => {
    const first = attemptFor(entry("Rent"), null, newId);
    expect(attemptFor(entry("Rent for March"), first, newId).id).not.toBe(first.id);
  });
});
