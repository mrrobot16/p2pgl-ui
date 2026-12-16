import { describe, expect, test } from "bun:test";

import { accountNames, NO_NAMES } from "@/lib/accounts/account-display";
import { balancingFill, blankLine, checkEntry, columnTotals, currencyChoices, defaultReversalDate, reversalDateNote, linesAsCsv, linesFromPaste, projectOnNewLine, reversalOf, withAccount, withoutZeroValueLines, type FormAccount, type JournalForm, type JournalLine } from "@/lib/transactions/journal-entry";

function account(name: string, currencies: string[] = ["USD"], closedOn: string | null = null): FormAccount {
  return { name, openedOn: "2026-01-01", closedOn, currencies, metadata: [] };
}

const ACCOUNTS = [account("Expenses:Office:Rent"), account("Assets:Bank:Checking"), account("Assets:Euro", ["EUR"]), account("Equity:Opening-Balances", []), account("Assets:Old", ["GBP"], "2026-06-30")];

function line(accountName: string, debit = "", credit = ""): JournalLine {
  return { ...blankLine(), account: accountName, debit, credit };
}

const form = (lines: JournalLine[], extra: Partial<Omit<JournalForm, "lines">> = {}): JournalForm => ({ date: "2026-03-31", reference: "", payee: "", currency: "USD", memo: "March rent", lines: [...lines, blankLine(), blankLine()], ...extra });

describe("checkEntry", () => {
  test("a balanced entry: a posting per used line, debits positive, credits negative, the memo as narration, its type and number", () => {
    expect(checkEntry(form([line("Expenses:Office:Rent", "500"), line("Assets:Bank:Checking", "", "$500.00")], { reference: " 7 " }), ACCOUNTS)).toEqual({
      ok: true,
      input: {
        date: "2026-03-31",
        narration: "March rent",
        metadata: [
          { key: "ui-type", value: "journal" },
          { key: "ui-ref", value: "7" }
        ],
        postings: [
          { account: "Expenses:Office:Rent", amount: { number: "500", currency: "USD" } },
          { account: "Assets:Bank:Checking", amount: { number: "-500.00", currency: "USD" } }
        ]
      }
    });
  });

  test("the old app's refusals, in its words", () => {
    const cases: [JournalLine[], Partial<{ date: string; currency: string }>, string][] = [
      [[line("Expenses:Office:Rent", "1"), line("Assets:Bank:Checking", "", "1")], { date: "" }, "Enter the journal date."],
      [[line("Expenses:Office:Rent", "1")], {}, "A journal entry needs at least two lines."],
      [[line("Expenses:Office:Rent", "1"), line("", "", "1")], {}, "Every line with an amount needs an account."],
      [[line("Expenses:Office:Rent", "1", "1"), line("Assets:Bank:Checking", "", "1")], {}, "A line can have a debit or a credit, not both."],
      [[line("Expenses:Office:Rent", "1"), line("Assets:Bank:Checking")], {}, "Every line needs a debit or a credit amount."],
      [[line("Expenses:Office:Rent", "500.10"), line("Assets:Bank:Checking", "", "500")], {}, "Debits and credits must be equal (difference $0.10)."]
    ];
    for (const [lines, extra, error] of cases) expect(checkEntry(form(lines, extra), ACCOUNTS)).toEqual({ ok: false, error });
  });

  test("new refusals: a word for an amount, no currency, an account that doesn't take it", () => {
    expect(checkEntry(form([line("Expenses:Office:Rent", "five"), line("Assets:Bank:Checking", "", "5")]), ACCOUNTS)).toEqual({ ok: false, error: "Amounts are numbers, like 1250.50." });
    expect(checkEntry(form([line("Expenses:Office:Rent", "5"), line("Assets:Bank:Checking", "", "5")], { currency: " " }), ACCOUNTS)).toEqual({ ok: false, error: "Choose the currency." });
    expect(checkEntry(form([line("Expenses:Office:Rent", "5"), line("Assets:Euro", "", "5")]), ACCOUNTS)).toEqual({ ok: false, error: "Assets:Euro doesn't take USD." });
    expect(checkEntry(form([line("Expenses:Office:Rent", "5"), line("Assets:Bank:Checking", "", "5")], { reference: "7".repeat(1001) }), ACCOUNTS)).toEqual({ ok: false, error: "Journal no. can be at most 1,000 characters." });
    expect(checkEntry(form([line("Expenses:Office:Rent", "5"), line("Assets:Bank:Checking", "", "5")], { reference: "7".repeat(1000) }), ACCOUNTS).ok).toBe(true);
    // An account that takes any currency takes this one.
    expect(checkEntry(form([line("Expenses:Office:Rent", "5"), line("Equity:Opening-Balances", "", "5")]), ACCOUNTS).ok).toBe(true);
  });

  test("amounts go as typed: .5 as 0.5, without $ and commas", () => {
    const checked = checkEntry(form([line("Expenses:Office:Rent", "$1,000.50"), line("Expenses:Office:Rent", ".5"), line("Assets:Bank:Checking", "", "1001.00")]), ACCOUNTS);
    expect(checked.ok && checked.input.postings.map((posting) => posting.amount?.number)).toEqual(["1000.50", "0.5", "-1001.00"]);
  });

  test("exact decimals: 0.1 + 0.2 balances 0.3", () => {
    expect(checkEntry(form([line("Expenses:Office:Rent", "0.1"), line("Expenses:Office:Rent", "0.2"), line("Assets:Bank:Checking", "", "0.3")]), ACCOUNTS).ok).toBe(true);
    expect(columnTotals([line("x", "0.1"), line("y", "0.2")]).debit.toFixed()).toBe("0.3");
  });
});

describe("a line's project", () => {
  const KITCHEN = { identifier: "kitchen-remodel", name: "Kitchen remodel", status: "in-progress" as const };
  const GARAGE = { identifier: "garage", name: "Garage", status: "completed" as const };
  const tile = { ...line("Expenses:Office:Rent", "500"), description: "Tile", project: "kitchen-remodel" };

  test("is sent on its line, after its description; a line without one carries none", () => {
    const checked = checkEntry(form([tile, line("Assets:Bank:Checking", "", "500")]), ACCOUNTS);
    expect(checked.ok && checked.input.postings).toEqual([
      {
        account: "Expenses:Office:Rent",
        amount: { number: "500", currency: "USD" },
        metadata: [
          { key: "ui-memo", value: "Tile" },
          { key: "ui-dim-project", value: "kitchen-remodel" }
        ]
      },
      { account: "Assets:Bank:Checking", amount: { number: "-500", currency: "USD" } }
    ]);
  });

  test("a line with only a project is a line: it needs its account and amount", () => {
    expect(checkEntry(form([line("Expenses:Office:Rent", "500"), line("Assets:Bank:Checking", "", "500"), { ...blankLine(), project: "kitchen-remodel" }]), ACCOUNTS)).toEqual({ ok: false, error: "Every line with an amount needs an account." });
  });

  test("a line's account decides whether it keeps its project: income and expenses do, another clears it, none leaves it", () => {
    expect(withAccount(tile, "Income:Sales")).toEqual({ ...tile, account: "Income:Sales" });
    expect(withAccount(tile, "Assets:Bank:Checking")).toEqual({ ...tile, account: "Assets:Bank:Checking", project: "" });
    expect(withAccount(tile, "")).toEqual({ ...tile, account: "" });
    // A copy of a line, or a pasted row: its project only on an income or expense line.
    expect(projectOnNewLine("Expenses:Office:Rent", "garage")).toBe("garage");
    expect(projectOnNewLine("Liabilities:Loan", "garage")).toBe("");
    expect(projectOnNewLine("", "garage")).toBe("");
  });

  test("the reversal keeps each line in its project, and nothing else of the line's", () => {
    const checked = checkEntry(form([tile, line("Assets:Bank:Checking", "", "500")]), ACCOUNTS);
    if (!checked.ok) throw new Error(checked.error);
    expect(reversalOf(checked.input, "2026-04-01").postings).toEqual([
      { account: "Expenses:Office:Rent", amount: { number: "-500", currency: "USD" }, metadata: [{ key: "ui-dim-project", value: "kitchen-remodel" }] },
      { account: "Assets:Bank:Checking", amount: { number: "500", currency: "USD" } }
    ]);
  });

  test("Export CSV names it in a fifth column once the company has projects; Paste Excel reads it back", () => {
    const csv = linesAsCsv([tile, line("Assets:Bank:Checking", "", "500")], NO_NAMES, [GARAGE, KITCHEN]);
    expect(csv).toBe('"Account","Debits","Credits","Description","Project"\n"Expenses › Office › Rent","500","","Tile","Kitchen remodel"\n"Assets › Bank › Checking","","500","",""');
    expect(linesAsCsv([tile], NO_NAMES, [])).toBe('"Account","Debits","Credits","Description"\n"Expenses › Office › Rent","500","","Tile"');
    const pasted = linesFromPaste(`${csv}\nAssets:Bank:Checking\t\t5\t\tGarage`, ACCOUNTS, [GARAGE, KITCHEN]);
    // Garage is completed: not given to a new line.
    expect(pasted.slice(0, 3).map((each) => each.project)).toEqual(["kitchen-remodel", "", ""]);
    // A project on a line that isn't income or an expense is left out.
    expect(linesFromPaste("Assets:Bank:Checking\t5\t\t\tKitchen remodel\nExpenses:Office:Rent\t\t5\t\tKitchen remodel", ACCOUNTS, [KITCHEN]).slice(0, 2).map((each) => each.project)).toEqual(["", "kitchen-remodel"]);
    expect(linesFromPaste(csv, ACCOUNTS)[0].project).toBe("");
  });
});

describe("the rest of the form", () => {
  test("currencies the open accounts take, the most used first", () => {
    expect(currencyChoices(ACCOUNTS)).toEqual(["USD", "EUR"]);
  });

  test("the reversal swaps every debit and credit, on its own date, numbered <no.>-R", () => {
    const checked = checkEntry(form([line("Expenses:Office:Rent", "500"), line("Assets:Bank:Checking", "", "500")], { reference: "7" }), ACCOUNTS);
    if (!checked.ok) throw new Error(checked.error);
    expect(reversalOf(checked.input, "2026-04-01")).toEqual({
      date: "2026-04-01",
      narration: 'Reversal of "March rent" of 2026-03-31',
      metadata: [
        { key: "ui-type", value: "journal" },
        { key: "ui-ref", value: "7-R" }
      ],
      postings: [
        { account: "Expenses:Office:Rent", amount: { number: "-500", currency: "USD" } },
        { account: "Assets:Bank:Checking", amount: { number: "500", currency: "USD" } }
      ]
    });
    expect(defaultReversalDate("2026-12-15")).toBe("2027-01-01");
  });

  test("Clear 0 Value Lines keeps only lines with a debit or credit other than zero, whatever their account; two at least", () => {
    const kept = withoutZeroValueLines([
      line("Expenses:Office:Rent", "75.00"),
      line("Expenses:Office:Supplies", "0"),
      line("Expenses:Office:Supplies"),
      line(""),
      line("", "", "0.00"),
      line("Expenses:Office:Rent", "fifty"),
      line("Assets:Bank:Checking", "", "75.00")
    ]);
    expect(kept.map(({ account: name, debit, credit }) => [name, debit, credit])).toEqual([
      ["Expenses:Office:Rent", "75.00", ""],
      ["Expenses:Office:Rent", "fifty", ""],
      ["Assets:Bank:Checking", "", "75.00"]
    ]);
    expect(withoutZeroValueLines([line("Expenses:Office:Rent", "0")])).toHaveLength(2);
    expect(withoutZeroValueLines([line("Expenses:Office:Rent", "0")]).every((blank) => blank.account === "")).toBe(true);
  });

  test("Export CSV and Paste Excel go both ways; pasted accounts match by either name, any case", () => {
    const csv = linesAsCsv([{ ...line("Expenses:Office:Rent", "500"), description: "March" }, line("Assets:Bank:Checking", "", "500"), line("")], NO_NAMES);
    expect(csv).toBe('"Account","Debits","Credits","Description"\n"Expenses › Office › Rent","500","","March"\n"Assets › Bank › Checking","","500",""');
    const pasted = linesFromPaste(`${csv}\nnot an account\t$1,000.00\t`, ACCOUNTS);
    expect(pasted.slice(0, 3).map(({ account: name, debit, credit, description }) => [name, debit, credit, description])).toEqual([
      ["Expenses:Office:Rent", "500", "", "March"],
      ["Assets:Bank:Checking", "", "500", ""],
      ["", "1000.00", "", ""]
    ]);
    expect(pasted).toHaveLength(8);
    expect(linesFromPaste("expenses:office:rent\t5\t", ACCOUNTS)[0].account).toBe("Expenses:Office:Rent");
    const typed = [...ACCOUNTS, { ...account("Assets:Main:Petty-Cash"), metadata: [{ key: "ui-name", value: "Petty Cash" }] }];
    expect(linesAsCsv([line("Assets:Main:Petty-Cash", "5")], accountNames(typed))).toBe('"Account","Debits","Credits","Description"\n"Assets › Main › Petty Cash","5","",""');
    expect(linesFromPaste("assets › main › petty cash\t5\t", typed)[0].account).toBe("Assets:Main:Petty-Cash");
    expect(linesFromPaste("Assets:Main:Petty-Cash\t5\t", typed)[0].account).toBe("Assets:Main:Petty-Cash");
  });
});

describe("Save fills the one missing amount", () => {
  const amounts = (lines: readonly JournalLine[]) => lines.map(({ account, debit, credit }) => [account, debit, credit]);

  test("a line with an account and no amount gets the difference on the short side, and the form says so", () => {
    const filled = balancingFill([line("Expenses:Travel", "500"), line("Liabilities:Loan"), blankLine()], "USD");
    expect(amounts(filled?.lines ?? []).slice(0, 2)).toEqual([
      ["Expenses:Travel", "500", ""],
      ["Liabilities:Loan", "", "500.00"]
    ]);
    expect(filled?.message).toBe("Line 2's credit was filled in with $500.00 to balance the entry. Check it and save again.");
    // Credits ahead: a debit, keeping more places when the others have them.
    expect(amounts(balancingFill([line("Assets:Bank", "", "10.125"), line("Expenses:Fees", "", "2"), line("Expenses:Travel")], "USD")?.lines ?? [])[2]).toEqual(["Expenses:Travel", "12.125", ""]);
  });

  test("nothing to fill: two lines without amounts, totals already equal, an amount that isn't a number, or no currency", () => {
    expect(balancingFill([line("Expenses:Travel", "500"), line("Liabilities:Loan"), line("Assets:Bank")], "USD")).toBeNull();
    expect(balancingFill([line("Expenses:Travel", "500"), line("Assets:Bank", "", "500"), line("Liabilities:Loan")], "USD")).toBeNull();
    expect(balancingFill([line("Expenses:Travel", "five"), line("Liabilities:Loan")], "USD")).toBeNull();
    expect(balancingFill([line("Expenses:Travel", "500"), line("Liabilities:Loan")], "")).toBeNull();
  });
});

describe("a reversal dated before its entry", () => {
  test("says so, with the entry's date; the same day, a later one, or a date not whole says nothing", () => {
    expect(reversalDateNote("2026-11-30", "2026-12-09")).toBe("Dated before the entry it reverses (12/09/2026).");
    expect(reversalDateNote("2026-12-09", "2026-12-09")).toBeNull();
    expect(reversalDateNote("2027-01-01", "2026-12-09")).toBeNull();
    expect(reversalDateNote("", "2026-12-09")).toBeNull();
    expect(reversalDateNote("2026-11-30", null)).toBeNull();
  });
});
