import { describe, expect, test } from "bun:test";

import { editRow, editRowInput, rowSnapshot } from "@/lib/register/edit-row";
import { checkEntryRow, type EntryRowForm } from "@/lib/register/entry-row";
import type { EditableEntry } from "@/lib/transactions/edit-entry";

const CHECKING = "Assets:Bank:Checking";

const posting = (account: string, number: string, extra: Partial<EditableEntry["postings"][number]> = {}): EditableEntry["postings"][number] => ({
  account,
  amount: { number, currency: "USD" },
  cost: null,
  price: null,
  totalPrice: false,
  bankLine: false,
  metadata: [],
  ...extra
});

const entry = (postings: EditableEntry["postings"], type: string | null = "check", extra: Partial<EditableEntry> = {}): EditableEntry => ({
  txid: "a".repeat(64),
  date: "2026-03-31",
  flag: "!",
  payee: "Landlord",
  narration: "March rent",
  tags: ["rent"],
  links: ["lease-7"],
  bankChange: null,
  metadata: [{ key: "ui-id", value: "first" }, ...(type === null ? [] : [{ key: "ui-type", value: type }]), { key: "ui-ref", value: "1001" }, { key: "filename", value: "books.bean" }],
  postings,
  ...extra
});

const RENT = entry([posting("Expenses:Rent", "1500.00", { metadata: [{ key: "ui-memo", value: "Office" }, { key: "ui-class", value: "west" }, { key: "lineno", value: "12" }] }), posting(CHECKING, "-1500.00", { metadata: [{ key: "ui-cleared", value: "yes" }] })]);

/** The row as saved after `change`: what editTransaction is sent. */
function saved(source: EditableEntry, change: (form: EntryRowForm) => EntryRowForm = (form) => form) {
  const row = editRow(source, CHECKING);
  if (row === null) throw new Error("doesn't fit");
  const form = change(row.form);
  const checked = checkEntryRow(form, CHECKING);
  if (!checked.ok) throw new Error(checked.error);
  return editRowInput(checked.input, row, form.lines);
}

describe("an entry in the register's row", () => {
  test("a check fills the row as entered: its type, number, payee, account, memo and amount in Payment", () => {
    const row = editRow(RENT, CHECKING);
    expect(row?.form).toEqual({ type: "check", date: "2026-03-31", reference: "1001", payee: "Landlord", account: "Expenses:Rent", project: "", memo: "March rent", amount: "1500.00", column: 0, currency: "USD", lines: null });
    expect([row?.typeLabel, row?.fromBank, row?.amountLocked, row?.accountLocked]).toEqual(["Check", false, false, false]);
  });

  test("saved unchanged, nothing is lost: flag, tags, links, the entry's keys, each line's keys and the other line's description", () => {
    expect(saved(RENT)).toEqual({
      date: "2026-03-31",
      payee: "Landlord",
      narration: "March rent",
      flag: "!",
      tags: ["rent"],
      links: ["lease-7"],
      metadata: [
        { key: "ui-id", value: "first" },
        { key: "ui-type", value: "check" },
        { key: "ui-ref", value: "1001" }
      ],
      postings: [
        { account: CHECKING, amount: { number: "-1500.00", currency: "USD" }, metadata: [{ key: "ui-cleared", value: "yes" }] },
        {
          account: "Expenses:Rent",
          amount: { number: "1500.00", currency: "USD" },
          metadata: [
            { key: "ui-memo", value: "Office" },
            { key: "ui-class", value: "west" }
          ]
        }
      ]
    });
  });

  test("a change goes in; the number cleared leaves the entry's type", () => {
    const input = saved(RENT, (form) => ({ ...form, reference: "", payee: "New landlord", amount: "1600", account: "Expenses:Office" }));
    expect(input.payee).toBe("New landlord");
    expect(input.metadata).toEqual([
      { key: "ui-id", value: "first" },
      { key: "ui-type", value: "check" }
    ]);
    expect(input.postings.map((each) => [each.account, each.amount?.number])).toEqual([
      [CHECKING, "-1600.00"],
      ["Expenses:Office", "1600.00"]
    ]);
  });

  test("a split: its lines in the register's direction, each with its description; a saved line keeps its keys, a new one has none", () => {
    const split = entry(
      [
        posting(CHECKING, "97.00"),
        posting("Income:Sales", "-100.00", { metadata: [{ key: "ui-memo", value: "Order 7" }, { key: "ui-class", value: "east" }] }),
        posting("Expenses:Fees", "3.00")
      ],
      "deposit"
    );
    const row = editRow(split, CHECKING);
    expect(row?.form.column).toBe(1);
    expect(row?.form.lines?.map((line) => [line.account, line.amount, line.description])).toEqual([
      ["Income:Sales", "100.00", "Order 7"],
      ["Expenses:Fees", "-3.00", ""]
    ]);
    const input = saved(split, (form) => ({
      ...form,
      amount: "107",
      lines: [...(form.lines ?? []).map((line, index) => (index === 0 ? { ...line, description: "Order 8" } : line)), { key: "added", account: "Income:Tips", description: "", amount: "10", project: "" }]
    }));
    expect(input.postings.map((each) => [each.account, each.amount?.number, each.metadata])).toEqual([
      [CHECKING, "107.00", []],
      [
        "Income:Sales",
        "-100.00",
        [
          { key: "ui-class", value: "east" },
          { key: "ui-memo", value: "Order 8" }
        ]
      ],
      ["Expenses:Fees", "3.00", []],
      ["Income:Tips", "-10.00", []]
    ]);
  });

  test("a line's project shows in the row; changed or cleared, it's sent as chosen, the line's other keys kept", () => {
    const project = (value: string) => ({ key: "ui-dim-project", value });
    const kitchen = entry([posting(CHECKING, "-1500.00"), posting("Expenses:Rent", "1500.00", { metadata: [{ key: "ui-memo", value: "Office" }, project("kitchen-remodel")] })]);
    expect(editRow(kitchen, CHECKING)?.form.project).toBe("kitchen-remodel");
    expect(saved(kitchen).postings[1].metadata).toEqual([{ key: "ui-memo", value: "Office" }, project("kitchen-remodel")]);
    expect(saved(kitchen, (form) => ({ ...form, project: "deck" })).postings[1].metadata).toEqual([{ key: "ui-memo", value: "Office" }, project("deck")]);
    expect(saved(kitchen, (form) => ({ ...form, project: "" })).postings[1].metadata).toEqual([{ key: "ui-memo", value: "Office" }]);
    const form = editRow(kitchen, CHECKING)?.form;
    if (!form) throw new Error("doesn't fit");
    expect(rowSnapshot({ ...form, project: "deck" })).not.toBe(rowSnapshot(form));

    // A split's lines each show their own, and a change to one counts as a change.
    const split = entry([posting(CHECKING, "-80.00"), posting("Expenses:Office", "50.00", { metadata: [project("deck")] }), posting("Expenses:Meals", "30.00")], "expense");
    const lines = editRow(split, CHECKING)?.form.lines ?? [];
    expect(lines.map((line) => line.project)).toEqual(["deck", ""]);
    expect(saved(split, (shown) => ({ ...shown, lines: lines.map((line) => ({ ...line, project: "kitchen-remodel" })) })).postings.map((each) => each.metadata)).toEqual([[], [project("kitchen-remodel")], [project("kitchen-remodel")]]);
    const splitForm = editRow(split, CHECKING)?.form;
    if (!splitForm) throw new Error("doesn't fit");
    expect(rowSnapshot({ ...splitForm, lines: lines.map((line) => ({ ...line, project: "" })) })).not.toBe(rowSnapshot(splitForm));
  });

  test("a project on the entry itself (typed into the .bean) shows on its lines and is saved on each; the bank's line shows only its own", () => {
    const project = { key: "ui-dim-project", value: "deck" };
    const typedIn = entry([posting(CHECKING, "-20.00"), posting("Expenses:Office", "20.00")], "expense", { metadata: [{ key: "ui-id", value: "first" }, project] });
    expect(editRow(typedIn, CHECKING)?.form.project).toBe("deck");
    const input = saved(typedIn, (form) => ({ ...form, memo: "Changed" }));
    expect(input.metadata).toEqual([{ key: "ui-id", value: "first" }]);
    expect(input.postings.map((each) => each.metadata)).toEqual([[project], [project]]);
    // A line that says none of its own stays out of the entry's.
    const leftOut = entry([posting(CHECKING, "-20.00"), posting("Expenses:Office", "20.00", { metadata: [{ key: "ui-dim-project", value: "" }] })], "expense", { metadata: [project] });
    expect(editRow(leftOut, CHECKING)?.form.project).toBe("");
    const fromBank = entry([posting(CHECKING, "-20.00", { bankLine: true }), posting("Expenses:Office", "20.00")], null, { metadata: [project] });
    expect(editRow(fromBank, CHECKING)?.ownLineKeys).toEqual([]);
    expect(editRow(fromBank, CHECKING)?.form.project).toBe("deck");
  });

  test("a type the row can't hold it as leaves both columns open and keeps the entry's own type", () => {
    const journal = entry([posting(CHECKING, "-20.00"), posting("Expenses:Office", "20.00")], "journal");
    expect([editRow(journal, CHECKING)?.form.type, editRow(journal, CHECKING)?.typeLabel]).toEqual([null, "Journal entry"]);
    expect(saved(journal).metadata).toEqual([
      { key: "ui-id", value: "first" },
      { key: "ui-type", value: "journal" },
      { key: "ui-ref", value: "1001" }
    ]);
    // A check paid into this account, a transfer split, one from the bank feed with no type.
    expect(editRow(entry([posting(CHECKING, "20.00"), posting("Expenses:Office", "-20.00")], "check"), CHECKING)?.form.type).toBeNull();
    expect(editRow(entry([posting(CHECKING, "-20.00"), posting("Assets:Savings", "10.00"), posting("Assets:Cash", "10.00")], "transfer"), CHECKING)?.form.type).toBeNull();
    expect(editRow(entry([posting(CHECKING, "-20.00"), posting("Expenses:Office", "20.00")], null), CHECKING)?.typeLabel).toBe("");
  });

  test("from the bank: the date is greyed; the bank's line's amount, and its account when it's the other side", () => {
    const own = editRow(entry([posting(CHECKING, "-20.00", { bankLine: true }), posting("Expenses:Office", "20.00")], null), CHECKING);
    expect([own?.fromBank, own?.amountLocked, own?.accountLocked]).toEqual([true, true, false]);
    const other = editRow(entry([posting(CHECKING, "20.00"), posting("Liabilities:Visa", "-20.00", { bankLine: true })], null), CHECKING);
    expect([other?.fromBank, other?.amountLocked, other?.accountLocked]).toEqual([true, true, true]);
  });

  test("what doesn't fit opens in the form: several lines here, several currencies, a cost, a price, a total price, the bank's line among several", () => {
    const fits = (postings: EditableEntry["postings"]) => editRow(entry(postings), CHECKING) !== null;
    expect(fits([posting(CHECKING, "-20.00"), posting(CHECKING, "-5.00"), posting("Expenses:Office", "25.00")])).toBe(false);
    expect(fits([posting(CHECKING, "-20.00"), { ...posting("Expenses:Travel", "18.00"), amount: { number: "18.00", currency: "EUR" } }])).toBe(false);
    expect(fits([posting(CHECKING, "-1500.00"), posting("Assets:Stocks", "10", { cost: { number: "150.00", currency: "USD" } })])).toBe(false);
    expect(fits([posting(CHECKING, "-11.00"), posting("Assets:Euros", "10", { price: { number: "1.10", currency: "USD" } })])).toBe(false);
    expect(fits([posting(CHECKING, "-11.00"), posting("Assets:Euros", "10", { totalPrice: true })])).toBe(false);
    expect(fits([posting(CHECKING, "20.00"), posting("Liabilities:Visa", "-15.00", { bankLine: true }), posting("Expenses:Fees", "-5.00")])).toBe(false);
    expect(fits([posting(CHECKING, "0.00"), posting("Expenses:Office", "0.00")])).toBe(false);
  });

  test("whether anything changed: 1500, 1500.0 and 1500.00 are the same; a payee isn't", () => {
    const form = editRow(RENT, CHECKING)?.form;
    if (!form) throw new Error("doesn't fit");
    expect(rowSnapshot({ ...form, amount: "1500" })).toBe(rowSnapshot(form));
    expect(rowSnapshot({ ...form, payee: "Landlord " })).toBe(rowSnapshot(form));
    expect(rowSnapshot({ ...form, payee: "Other" })).not.toBe(rowSnapshot(form));
  });
});
