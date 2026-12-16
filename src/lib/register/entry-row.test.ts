import { describe, expect, test } from "bun:test";

import type { SplitLine } from "@/lib/banking/split";
import { accountForPayee, checkEntryRow, knownPayees, lateEntryAccounts, mayPostTo, nextCheckNumber, rowCurrencies, typeColumn, type EntryRowForm } from "@/lib/register/entry-row";
import { addLabel, registerEntryTypes, shownEntryType } from "@/lib/register/entry-types";

const CHECKING = "Assets:Bank:Checking";
const typed = (type: string) => [{ key: "ui-type", value: type }];
const row = (payee: string | null, otherAccounts: string[], type?: string, reference?: string) => ({ payee, otherAccounts, entryMetadata: [...(type ? typed(type) : []), ...(reference ? [{ key: "ui-ref", value: reference }] : [])] });
const form = (changed: Partial<EntryRowForm> = {}): EntryRowForm => ({ type: "check", date: "2026-12-07", reference: "", payee: "", account: "Expenses:Office", project: "", memo: "", amount: "80", column: 0, currency: "USD", lines: null, ...changed });
const line = (account: string, amount: string, description = "", project = ""): SplitLine => ({ key: account + amount, account, amount, description, project });
const account = (name: string, openedOn: string, currencies = ["USD"]) => ({ name, openedOn, closedOn: null, currencies, metadata: [] });

describe("the types", () => {
  test("a bank's, a card's, an other current asset's, a transfer for the rest; an asset without a type gets a bank's", () => {
    expect(registerEntryTypes({ name: CHECKING, metadata: typed("bank") })).toEqual(["check", "deposit", "expense", "transfer"]);
    expect(registerEntryTypes({ name: CHECKING, metadata: [] })[0]).toBe("check");
    expect(registerEntryTypes({ name: "Liabilities:Visa", metadata: typed("credit-card") })).toEqual(["expense", "cc-credit", "transfer"]);
    // An other current asset takes an expense, as QuickBooks' Expense may be paid from one; no check or deposit.
    expect(registerEntryTypes({ name: "Assets:Prepaid", metadata: typed("other-current-asset") })).toEqual(["expense", "transfer"]);
    expect(registerEntryTypes({ name: "Assets:Van", metadata: typed("fixed-asset") })).toEqual(["transfer"]);
    expect(registerEntryTypes({ name: "Assets:Deposits", metadata: typed("other-asset") })).toEqual(["transfer"]);
    expect(registerEntryTypes({ name: "Equity:Owner" })).toEqual(["transfer"]);
  });

  test("their words, their column and the accounts they may use", () => {
    expect([addLabel("check"), addLabel("cc-credit")]).toEqual(["Add check", "Add CC credit"]);
    expect([shownEntryType(typed("cc-credit")), shownEntryType(typed("journal")), shownEntryType([]), shownEntryType(typed("bank"))]).toEqual(["CC credit", "Journal entry", "", ""]);
    expect([typeColumn("check"), typeColumn("expense"), typeColumn("deposit"), typeColumn("cc-credit"), typeColumn("transfer")]).toEqual([0, 0, 1, 1, null]);
    expect(mayPostTo("transfer", "Expenses:Office", CHECKING)).toBe(false);
    expect(mayPostTo("transfer", "Liabilities:Visa", CHECKING)).toBe(true);
    expect(mayPostTo("check", CHECKING, CHECKING)).toBe(false);
  });
});

describe("from the rows on screen", () => {
  const rows = [row("Uber", ["Expenses:Meals", "Expenses:Travel"]), row("uber ", ["Expenses:Travel"]), row("Uber", ["Expenses:Old"]), row("Staples", ["Expenses:Office"], "check", "1042"), row(null, [], "check", "0999"), row("Ana", [], "journal", "5000"), row("Ana", [], "check", "DEBIT")];

  test("the next check number: after the highest, checks only", () => {
    expect(nextCheckNumber(rows)).toBe("1043");
    expect(nextCheckNumber([row("Ana", [], "deposit", "7")])).toBe("");
  });

  test("the payees, and the account last used for one, never a split's", () => {
    expect(knownPayees([row("Uber", []), row(null, []), row("Ana", []), row("Uber", [])])).toEqual(["Ana", "Uber"]);
    expect(accountForPayee("uber", rows, ["Expenses:Travel", "Expenses:Old"])).toBe("Expenses:Travel");
    expect(accountForPayee("Uber", rows, ["Expenses:Old"])).toBe("Expenses:Old");
    expect(accountForPayee("Ub", rows, ["Expenses:Travel"])).toBe("");
    expect(accountForPayee("", rows, ["Expenses:Travel"])).toBe("");
  });
});

describe("saving", () => {
  test("money out is negative on the register's account, money in positive; the other side opposite", () => {
    const out = checkEntryRow(form({ reference: " 1042 ", payee: " Staples ", memo: "Ink" }), CHECKING);
    expect(out).toEqual({
      ok: true,
      input: {
        date: "2026-12-07",
        payee: "Staples",
        narration: "Ink",
        metadata: [{ key: "ui-type", value: "check" }, { key: "ui-ref", value: "1042" }],
        postings: [
          { account: CHECKING, amount: { number: "-80.00", currency: "USD" } },
          { account: "Expenses:Office", amount: { number: "80.00", currency: "USD" }, metadata: [] }
        ]
      }
    });
    const into = checkEntryRow(form({ type: "deposit", column: 1, amount: "$1,250.5", account: "Income:Sales" }), CHECKING);
    expect(into.ok && into.input.postings.map((posting) => posting.amount?.number)).toEqual(["1250.50", "-1250.50"]);
  });

  test("a split's lines, a minus one the other way, each with its description", () => {
    const split = checkEntryRow(form({ type: "deposit", column: 1, amount: "97", lines: [line("Income:Sales", "100", "Order 7"), line("Expenses:Fees", "-3")] }), CHECKING);
    expect(split.ok && split.input.postings.map((posting) => [posting.account, posting.amount?.number])).toEqual([[CHECKING, "97.00"], ["Income:Sales", "-100.00"], ["Expenses:Fees", "3.00"]]);
    expect(split.ok && split.input.postings[1].metadata).toEqual([{ key: "ui-memo", value: "Order 7" }]);
  });

  test("a project on the one account's line, never the register's; each split line its own, after its description", () => {
    const one = checkEntryRow(form({ project: "kitchen-remodel" }), CHECKING);
    expect(one.ok && one.input.postings.map((posting) => posting.metadata)).toEqual([undefined, [{ key: "ui-dim-project", value: "kitchen-remodel" }]]);
    const split = checkEntryRow(form({ amount: "80", lines: [line("Expenses:Office", "50", "Paint", "kitchen-remodel"), line("Expenses:Meals", "30", "", "deck")] }), CHECKING);
    expect(split.ok && split.input.postings.map((posting) => posting.metadata)).toEqual([
      undefined,
      [
        { key: "ui-memo", value: "Paint" },
        { key: "ui-dim-project", value: "kitchen-remodel" }
      ],
      [{ key: "ui-dim-project", value: "deck" }]
    ]);
    // One saved on a line that isn't income or an expense goes back as the row holds it.
    const kept = checkEntryRow(form({ amount: "80", lines: [line("Assets:Prepaid", "50", "", "deck"), line("Expenses:Meals", "30")] }), CHECKING);
    expect(kept.ok && kept.input.postings.map((posting) => posting.metadata)).toEqual([undefined, [{ key: "ui-dim-project", value: "deck" }], []]);
  });

  test("what stops it", () => {
    const error = (changed: Partial<EntryRowForm>) => {
      const checked = checkEntryRow(form(changed), CHECKING);
      return checked.ok ? null : checked.error;
    };
    expect(error({ date: "" })).toBe("Date is required.");
    expect(error({ account: "" })).toBe("Select an account.");
    expect(error({ lines: [line("Expenses:Office", "80"), line("", "0")] })).toBe("Select an account.");
    expect([error({ amount: "" }), error({ amount: "0.00" })]).toEqual(["Enter an amount.", "Enter an amount."]);
    expect([error({ amount: "abc" }), error({ amount: "-5" })]).toEqual(["Amounts are numbers, like 1250.50.", "Amounts are numbers, like 1250.50."]);
    expect(error({ amount: "120", lines: [line("Expenses:Office", "80"), line("Expenses:Meals", "30")] })).toBe("The lines must add up to $120.00.");
  });

  test("accounts that open after the date, the register's own last", () => {
    const checked = checkEntryRow(form({ date: "2026-01-01" }), CHECKING);
    if (!checked.ok) throw new Error(checked.error);
    const late = lateEntryAccounts(checked.input, [account(CHECKING, "2026-02-01"), account("Expenses:Office", "2026-03-01")], CHECKING);
    expect(late.map((each) => each.label)).toEqual(["Office", "Checking"]);
    expect(lateEntryAccounts(checked.input, [account(CHECKING, "2026-01-01")], CHECKING)).toEqual([]);
    // No register's own (the Journal Entry form): each named the same way, in the entry's order.
    expect(lateEntryAccounts(checked.input, [account(CHECKING, "2026-02-01"), account("Expenses:Office", "2026-03-01")], null).map((each) => each.label)).toEqual(["Bank › Checking", "Office"]);
  });

  test("the currencies: the account's, or the books' when it takes any", () => {
    const accounts = [account(CHECKING, "2026-01-01", ["USD", "EUR"]), account("Assets:Any", "2026-01-01", []), account("Income:Sales", "2026-01-01")];
    expect(rowCurrencies(accounts, CHECKING)).toEqual(["USD", "EUR"]);
    expect(rowCurrencies(accounts, "Assets:Any")).toEqual(["USD", "EUR"]);
  });
});
