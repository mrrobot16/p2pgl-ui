import { describe, expect, test } from "bun:test";

import { changeText, changeTime, entryState, historyLines, isFromBank, NOT_USED, type EntryChange, type EntryHistory, type EntryVersion } from "@/lib/transactions/entry-history";

function version(txid: string, extra: Partial<EntryVersion> = {}): EntryVersion {
  return {
    txid,
    entryId: "first",
    current: false,
    date: "2026-12-01",
    flag: "*",
    payee: "Shop",
    narration: "Paper",
    tags: [],
    links: [],
    enteredBy: "user-ana",
    enteredByName: "Ana",
    bankChange: null,
    metadata: [],
    postings: [
      { account: "Expenses:Office", amount: { number: "10.00", currency: "USD" }, cost: null, price: null, totalPrice: false, bankLine: false, metadata: [] },
      { account: "Assets:Bank:Checking", amount: { number: "-10.00", currency: "USD" }, cost: null, price: null, totalPrice: false, bankLine: false, metadata: [] }
    ],
    ...extra
  };
}

function change(kind: EntryChange["kind"], from: string, to: string | null, at: string, extra: Partial<EntryChange> = {}): EntryChange {
  return { kind, from, to, by: "user-ben", byName: "Ben", at, applied: true, ...extra };
}

/** The time as the person's own clock shows it, worked out apart from Intl. */
function localTime(at: string): string {
  const moment = new Date(at);
  const twoDigits = (value: number) => String(value).padStart(2, "0");
  const hour = moment.getHours() % 12 === 0 ? 12 : moment.getHours() % 12;
  return `${twoDigits(moment.getMonth() + 1)}/${twoDigits(moment.getDate())}/${moment.getFullYear()}, ${hour}:${twoDigits(moment.getMinutes())} ${moment.getHours() < 12 ? "AM" : "PM"}`;
}

const EDITED_AT = "2026-12-08T15:04:00Z";
const DELETED_AT = "2026-12-09T09:15:00Z";

const edited: EntryHistory = {
  entryId: "first",
  currentTxid: "second",
  versionCount: 2,
  versions: [version("first"), version("second", { current: true, narration: "Paper and pens" })],
  changes: [change("EDITED", "first", "second", EDITED_AT)]
};

const deleted: EntryHistory = {
  ...edited,
  currentTxid: null,
  versions: [version("first"), version("second", { narration: "Paper and pens" })],
  changes: [change("EDITED", "first", "second", EDITED_AT), change("DELETED", "second", null, DELETED_AT)]
};

describe("the entry the window shows", () => {
  test("as it is now, whichever version's txid opened it", () => {
    expect(entryState(edited)).toEqual({ entry: edited.versions[1], deletion: null });
  });

  test("a deleted one as it was, with the delete that removed it", () => {
    const state = entryState(deleted);
    expect(state?.entry.txid).toBe("second");
    expect(state?.deletion?.kind).toBe("DELETED");
    expect(changeText(state?.deletion ?? change("DELETED", "", null, DELETED_AT))).toBe(`Deleted by Ben, ${localTime(DELETED_AT)}`);
  });

  test("a delete that lost to another server's edit doesn't count: the entry is in the books", () => {
    const lost: EntryHistory = { ...edited, changes: [change("DELETED", "first", null, DELETED_AT, { applied: false }), change("EDITED", "first", "second", EDITED_AT)] };
    expect(entryState(lost)?.deletion).toBeNull();
  });

  test("from the bank when a line is the bank's", () => {
    expect(isFromBank(version("plain"))).toBe(false);
    const fromBank = version("bank");
    expect(isFromBank({ ...fromBank, postings: fromBank.postings.map((posting, index) => ({ ...posting, bankLine: index === 1 })) })).toBe(true);
  });
});

describe("the history", () => {
  test("newest first, each change with who and when, then who entered it; each opens its version", () => {
    expect(historyLines(deleted)).toEqual([
      { key: "1", text: `Deleted by Ben, ${localTime(DELETED_AT)}`, note: null, txid: "second" },
      { key: "0", text: `Edited by Ben, ${localTime(EDITED_AT)}`, note: null, txid: "second" },
      { key: "entered", text: "Entered by Ana", note: null, txid: "first" }
    ]);
  });

  test("posted again from Bank transactions opens the version booked", () => {
    const again: EntryHistory = { ...deleted, currentTxid: "third", versions: [...deleted.versions, version("third", { current: true })], changes: [...deleted.changes, change("POSTED_AGAIN", "second", "third", "2026-12-10T10:02:00Z")] };
    expect(historyLines(again)[0]).toEqual({ key: "2", text: `Posted again from Bank transactions by Ben, ${localTime("2026-12-10T10:02:00Z")}`, note: null, txid: "third" });
  });

  test("a change that lost to another server's says so", () => {
    const lost: EntryHistory = { ...edited, changes: [change("EDITED", "first", "loser", EDITED_AT, { applied: false }), change("EDITED", "first", "second", EDITED_AT)] };
    expect(historyLines(lost)[1]).toMatchObject({ note: NOT_USED, txid: "loser" });
  });

  test("a change by the operator key says so; the person's id when gl-node has no name; Entered names nobody", () => {
    expect(changeText(change("EDITED", "first", "second", EDITED_AT, { by: null, byName: null }))).toBe(`Edited by Operator, ${localTime(EDITED_AT)}`);
    expect(changeText(change("DELETED", "second", null, DELETED_AT, { by: null, byName: null }))).toBe(`Deleted by Operator, ${localTime(DELETED_AT)}`);
    expect(changeText(change("EDITED", "first", "second", EDITED_AT, { byName: null }))).toBe(`Edited by user-ben, ${localTime(EDITED_AT)}`);
    const unnamed: EntryHistory = { ...edited, versions: [version("first", { enteredBy: null, enteredByName: null }), edited.versions[1]] };
    expect(historyLines(unnamed).at(-1)?.text).toBe("Entered");
  });

  test("past the latest 100 versions, the first isn't there, so neither is Entered by", () => {
    const long: EntryHistory = { ...edited, versionCount: 101, versions: [edited.versions[1]] };
    expect(historyLines(long).map((line) => line.key)).toEqual(["0"]);
  });

  test("the time has a plain space before AM and PM", () => {
    expect(changeTime(EDITED_AT)).not.toContain(" ");
    expect(changeTime(EDITED_AT)).toMatch(/^\d{2}\/\d{2}\/\d{4}, \d{1,2}:\d{2} [AP]M$/);
  });
});
