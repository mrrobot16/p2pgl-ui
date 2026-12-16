import { describe, expect, test } from "bun:test";

import { NO_NAMES } from "@/lib/accounts/account-display";
import { GlNodeError } from "@/lib/gl-node/client";
import { editForm, editInput, formSnapshot, type EditableEntry } from "@/lib/transactions/edit-entry";
import { amountLocked, checkEntry, lineFixed, type FormAccount } from "@/lib/transactions/journal-entry";
import { CHANGED_MEANWHILE, DELETED_MEANWHILE, ENTRY_DELETED_REFUSAL, saveRefusal, TOTAL_PRICE_REFUSAL } from "@/lib/transactions/save-refusal";

const posting = (account: string, number: string, currency = "USD", extra: Partial<EditableEntry["postings"][number]> = {}): EditableEntry["postings"][number] => ({
  account,
  amount: { number, currency },
  cost: null,
  price: null,
  totalPrice: false,
  bankLine: false,
  metadata: [],
  ...extra
});

const ENTRY: EditableEntry = {
  txid: "a".repeat(64),
  date: "2026-03-31",
  flag: "!",
  payee: "Landlord",
  narration: "March rent",
  tags: ["rent"],
  links: ["lease-7"],
  bankChange: null,
  metadata: [
    { key: "ui-id", value: "first" },
    { key: "ui-type", value: "check" },
    { key: "ui-ref", value: "1001" },
    { key: "filename", value: "books.bean" }
  ],
  postings: [
    posting("Expenses:Rent", "1500.00", "USD", { metadata: [{ key: "ui-memo", value: "Office" }, { key: "ui-class", value: "west" }, { key: "lineno", value: "12" }] }),
    posting("Assets:Bank:Checking", "-1500.00")
  ]
};

const ACCOUNTS: FormAccount[] = ["Expenses:Rent", "Expenses:Repairs", "Assets:Bank:Checking", "Assets:Brokerage", "Assets:Euro"].map((name) => ({ name, openedOn: "2026-01-01", closedOn: null, currencies: [], metadata: [] }));

function sent(entry: EditableEntry, change: (form: ReturnType<typeof editForm>) => ReturnType<typeof editForm> = (form) => form) {
  const form = change(editForm(entry));
  const checked = checkEntry(form, ACCOUNTS);
  if (!checked.ok) throw new Error(checked.error);
  return editInput(checked.input, form.kept);
}

describe("a transaction to the form and back", () => {
  test("nothing is lost: the flag, tags, links, the entry's and lines' ui- keys, the payee and descriptions", () => {
    expect(sent(ENTRY)).toEqual({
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
        { account: "Expenses:Rent", amount: { number: "1500.00", currency: "USD" }, metadata: [{ key: "ui-class", value: "west" }, { key: "ui-memo", value: "Office" }] },
        { account: "Assets:Bank:Checking", amount: { number: "-1500.00", currency: "USD" } }
      ]
    });
  });

  test("what the person changes is sent; the number and payee cleared are gone", () => {
    const input = sent(ENTRY, (form) => ({ ...form, reference: "", payee: " ", lines: form.lines.map((line, index) => (index === 0 ? { ...line, account: "Expenses:Repairs", description: "" } : line)) }));
    expect(input.payee).toBeUndefined();
    expect(input.metadata).toEqual([
      { key: "ui-id", value: "first" },
      { key: "ui-type", value: "check" }
    ]);
    expect(input.postings[0]).toEqual({ account: "Expenses:Repairs", amount: { number: "1500.00", currency: "USD" }, metadata: [{ key: "ui-class", value: "west" }] });
  });

  test("the form opens with its lines, two blank ones at least, in one currency", () => {
    const form = editForm(ENTRY);
    expect(form.lines).toHaveLength(8);
    expect(form.lines.slice(0, 2).map(({ account, debit, credit, description, currency }) => [account, debit, credit, description, currency])).toEqual([
      ["Expenses:Rent", "1500.00", "", "Office", ""],
      ["Assets:Bank:Checking", "", "1500.00", "", ""]
    ]);
    expect([form.reference, form.payee, form.memo, form.currency, form.severalCurrencies, form.fromBank]).toEqual(["1001", "Landlord", "March rent", "USD", false, false]);
    const long = { ...ENTRY, postings: Array.from({ length: 9 }, (_unused, index) => posting(`Expenses:Rent`, index === 8 ? "-8" : "1")) };
    expect(editForm(long).lines).toHaveLength(11);
  });

  test("several currencies: each line keeps its own; costs and prices go back as shown, their amounts locked", () => {
    const entry: EditableEntry = {
      ...ENTRY,
      postings: [
        posting("Assets:Brokerage", "10", "AAPL", { cost: { number: "150.00", currency: "USD" } }),
        posting("Assets:Euro", "100.00", "EUR", { price: { number: "1.10", currency: "USD" } }),
        posting("Assets:Bank:Checking", "-1610.00")
      ]
    };
    const form = editForm(entry);
    expect([form.severalCurrencies, form.currency]).toEqual([true, ""]);
    expect(form.lines.slice(0, 3).map((line) => [line.currency, amountLocked(line), lineFixed(line)])).toEqual([
      ["AAPL", true, false],
      ["EUR", true, false],
      ["USD", false, false]
    ]);
    // gl-node weighs them, not the browser.
    expect(sent(entry).postings).toEqual([
      { account: "Assets:Brokerage", amount: { number: "10", currency: "AAPL" }, cost: { number: "150.00", currency: "USD" } },
      { account: "Assets:Euro", amount: { number: "100.00", currency: "EUR" }, price: { number: "1.10", currency: "USD" } },
      { account: "Assets:Bank:Checking", amount: { number: "-1610.00", currency: "USD" } }
    ]);
  });

  test("a total price is sent back as gl-node showed it, the line fixed; a bank line fixed too", () => {
    const entry: EditableEntry = {
      ...ENTRY,
      postings: [posting("Assets:Bank:Checking", "-110.00", "USD", { bankLine: true }), posting("Assets:Euro", "100.00", "EUR", { price: { number: "110.00", currency: "USD" }, totalPrice: true })]
    };
    const form = editForm(entry);
    expect(form.fromBank).toBe(true);
    expect(form.lines.slice(0, 2).map(lineFixed)).toEqual([true, true]);
    expect(form.lines.slice(0, 2).map((line) => line.currency)).toEqual(["USD", "EUR"]);
    expect(sent(entry).postings[1]).toEqual({ account: "Assets:Euro", amount: { number: "100.00", currency: "EUR" }, price: { number: "110.00", currency: "USD" } });
  });

  test("a change is anything the person can change, not the blank lines or spaces", () => {
    const form = editForm(ENTRY);
    const opened = formSnapshot(form);
    expect(formSnapshot({ ...form, memo: " March rent ", lines: [...form.lines, ...editForm(ENTRY).lines.slice(4)] })).toBe(opened);
    expect(formSnapshot({ ...form, payee: "Owner" })).not.toBe(opened);
    expect(formSnapshot({ ...form, currency: "EUR" })).not.toBe(opened);
    expect(formSnapshot({ ...form, lines: form.lines.map((line, index) => (index === 1 ? { ...line, description: "Rent" } : line)) })).not.toBe(opened);
  });
});

describe("a line's project, to the form and back", () => {
  const project = (identifier: string) => ({ key: "ui-dim-project", value: identifier });

  test("the form shows it and sends it back; changed or cleared, the line's other keys stay", () => {
    const entry: EditableEntry = { ...ENTRY, postings: [{ ...ENTRY.postings[0], metadata: [...ENTRY.postings[0].metadata, project("kitchen-remodel")] }, ENTRY.postings[1]] };
    const form = editForm(entry);
    expect(form.lines.slice(0, 2).map((line) => line.project)).toEqual(["kitchen-remodel", ""]);
    expect(form.lines[0].kept?.metadata).toEqual([{ key: "ui-class", value: "west" }]);
    expect(sent(entry).postings[0].metadata).toEqual([{ key: "ui-class", value: "west" }, { key: "ui-memo", value: "Office" }, project("kitchen-remodel")]);
    const changed = (to: string) => sent(entry, (opened) => ({ ...opened, lines: opened.lines.map((line, index) => (index === 0 ? { ...line, project: to } : line)) })).postings[0].metadata;
    expect(changed("garage")).toEqual([{ key: "ui-class", value: "west" }, { key: "ui-memo", value: "Office" }, project("garage")]);
    expect(changed("")).toEqual([{ key: "ui-class", value: "west" }, { key: "ui-memo", value: "Office" }]);
    expect(formSnapshot({ ...form, lines: form.lines.map((line, index) => (index === 1 ? { ...line, project: "garage" } : line)) })).not.toBe(formSnapshot(form));
  });

  test("one on the entry itself (typed into the .bean) shows on each line, and is saved on the lines instead", () => {
    const entry: EditableEntry = { ...ENTRY, metadata: [...ENTRY.metadata, project("kitchen-remodel")], postings: [ENTRY.postings[0], { ...ENTRY.postings[1], metadata: [project("garage")] }] };
    expect(editForm(entry).lines.slice(0, 2).map((line) => line.project)).toEqual(["kitchen-remodel", "garage"]);
    const saved = sent(entry);
    expect(saved.metadata?.some((each) => each.key === "ui-dim-project")).toBe(false);
    expect(saved.postings.map((posting) => (posting.metadata ?? []).filter((each) => each.key === "ui-dim-project"))).toEqual([[project("kitchen-remodel")], [project("garage")]]);
  });

  test("a line that can't change (the bank's, a total price) isn't given the entry's", () => {
    const entry: EditableEntry = { ...ENTRY, metadata: [...ENTRY.metadata, project("kitchen-remodel")], postings: [posting("Assets:Bank:Checking", "-1500.00", "USD", { bankLine: true }), posting("Expenses:Rent", "1500.00")] };
    expect(editForm(entry).lines.slice(0, 2).map((line) => line.project)).toEqual(["", "kitchen-remodel"]);
    expect(sent(entry).postings[0]).toEqual({ account: "Assets:Bank:Checking", amount: { number: "-1500.00", currency: "USD" } });
  });
});

describe("why a save was refused", () => {
  const refused = (code: string, details: Record<string, string | null> = {}) => saveRefusal(new GlNodeError("graphql", "gl-node's words", { code, details }), NO_NAMES, "http://node");

  test("each refusal's words; Show the latest for a change made meanwhile", () => {
    expect(refused("NOT_CURRENT", { currentTxid: "b".repeat(64) })).toEqual({ text: CHANGED_MEANWHILE, latestTxid: "b".repeat(64) });
    expect(refused("NOT_CURRENT", { currentTxid: null })).toEqual({ text: DELETED_MEANWHILE, latestTxid: null });
    expect(refused("BREAKS_BALANCE_ASSERTION", { assertionAccount: "Assets:Bank:Checking", assertionDate: "2026-06-30" }).text).toBe("This would break a balance check on Assets › Bank › Checking dated 06/30/2026.");
    expect(refused("TOTAL_PRICE").text).toBe(TOTAL_PRICE_REFUSAL);
    expect(refused("ENTRY_DELETED").text).toBe(ENTRY_DELETED_REFUSAL);
  });

  test("anything else, and a refusal without its details, in gl-node's words", () => {
    expect(refused("NOT_CURRENT").text).toBe("gl-node's words");
    expect(refused("BREAKS_BALANCE_ASSERTION").text).toBe("gl-node's words");
    expect(refused("BANK_LINE_CHANGED")).toEqual({ text: "gl-node's words", latestTxid: null });
  });
});
