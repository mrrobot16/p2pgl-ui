import { describe, expect, test } from "bun:test";

import { NO_NAMES } from "@/lib/accounts/account-display";
import { addToChart, chartCurrency, chartName, chartProblems, chartRows, ledgerKind, openingDay, transactionsFromChoices, type ChartRow } from "@/lib/banking/bank-to-chart";
import type { BankAccount } from "@/lib/banking/banks";

function plaid(accountId: string, name: string, type: string, subtype: string | null, mask: string | null = null): BankAccount {
  return { accountId, name, mask, type, subtype, ledgerAccount: null, importFrom: null, currentBalance: null, balanceReadAt: null };
}

const checking = plaid("checking", "Plaid Checking", "depository", "checking", "0000");
const saving = plaid("saving", "Plaid Saving", "depository", "savings", "1111");
const card = plaid("card", "Plaid Credit Card", "credit", "credit card", "3333");
const market = plaid("market", "Plaid Money Market", "depository", "money market", "4444");
const business = plaid("business", "Plaid Business Credit Card", "credit", "credit card", "9999");

describe("the ledger account a Plaid account becomes", () => {
  test("the maintainer's table: root, type and detail type", () => {
    const kinds = [checking, saving, market, plaid("cd", "CD", "depository", "cd"), card, plaid("loan", "Mortgage", "loan", "mortgage"), plaid("brokerage", "Brokerage", "investment", "brokerage"), plaid("other", "Other", "other", null)].map((account) => {
      const kind = ledgerKind(account);
      return [kind.root, kind.details.type, kind.details.detailType];
    });
    expect(kinds).toEqual([
      ["Assets", "bank", "Checking"],
      ["Assets", "bank", "Savings"],
      ["Assets", "bank", "Money Market"],
      ["Assets", "bank", "Checking"],
      ["Liabilities", "credit-card", "Credit Card"],
      ["Liabilities", "long-term-liability", "Notes Payable"],
      ["Assets", "other-current-asset", "Investments - Other"],
      ["Assets", "other-current-asset", "Other Current Assets"]
    ]);
  });

  test("the currency Plaid gives with the balance, else the company's most used", () => {
    expect(chartCurrency({ currentBalance: { number: "110", currency: "CAD" } }, "USD")).toBe("CAD");
    expect(chartCurrency({ currentBalance: null }, "USD")).toBe("USD");
  });
});

describe("the list's rows and names", () => {
  test("every account not matched, ticked, under its root as New account names it", () => {
    const rows = chartRows([checking, saving, card, market, business], new Set(["saving"]), new Set());
    expect(rows.map((row) => [row.account.accountId, row.ticked, chartName(row)])).toEqual([
      ["checking", true, "Assets:Plaid-Checking"],
      ["card", true, "Liabilities:Plaid-Credit-Card"],
      ["market", true, "Assets:Plaid-Money-Market"],
      ["business", true, "Liabilities:Plaid-Business-Credit-Card"]
    ]);
  });

  test("a name already taken, in the chart (any case) or earlier in the list, gets the mask", () => {
    const second = plaid("checking-2", "Plaid Checking", "depository", "checking", "5555");
    const rows = chartRows([checking, second], new Set(), new Set(["assets:plaid-checking"]));
    expect(rows.map(chartName)).toEqual(["Assets:Plaid-Checking-0000", "Assets:Plaid-Checking-5555"]);
  });

  test("the New account form's words for a name that can't be used; an unticked row isn't checked", () => {
    const row = (account: BankAccount, typed: string, ticked = true): ChartRow => ({ account, ticked, typed });
    const problems = chartProblems([row(checking, ""), row(saving, "!!"), row(card, "Visa"), row(business, "Visa"), row(market, "", false)], new Set(), NO_NAMES);
    expect(problems).toEqual({
      checking: "Enter the account's name.",
      saving: "Use letters or digits in the name.",
      business: "There's already an account named Visa under Liabilities."
    });
    // A name kept as typed counts, and so does one in the books that only the spelling sets apart.
    const typed = new Map([["Liabilities:Business-Card", "Visa"]]);
    expect(chartProblems([row(card, "visa")], new Set(["Liabilities:Business-Card"]), typed)).toEqual({ card: "There's already an account named visa under Liabilities." });
    expect(chartProblems([row(card, "Visa!")], new Set(["Liabilities:Visa"]), NO_NAMES)).toEqual({ card: "There's already an account in the books as Liabilities:Visa." });
  });
});

describe("Get transactions from", () => {
  const today = new Date(2026, 11, 2);

  test("QuickBooks' choices, the day in the label", () => {
    expect(transactionsFromChoices(today).map((choice) => choice.label)).toEqual(["This year (January 1, 2026)", "Last year (January 1, 2025)", "Today", "Custom date"]);
  });

  test("the day the accounts open; a custom date only once it's a date", () => {
    expect(["this_year", "last_year", "today"].map((choice) => openingDay(choice as "this_year", "", today))).toEqual(["2026-01-01", "2025-01-01", "2026-12-02"]);
    expect(openingDay("custom", "2024-06-30", today)).toBe("2024-06-30");
    expect(openingDay("custom", "", today)).toBeNull();
  });
});

describe("addToChart", () => {
  test("opens each ticked account on the day with its metadata and currency; one refused doesn't stop the rest", async () => {
    const asked: Record<string, unknown>[] = [];
    const ask = async (operation: string, variables: Record<string, unknown>) => {
      asked.push(variables);
      if (variables.name === "Assets:Plaid-Saving") throw new Error("account already open");
      return {};
    };
    const rows: ChartRow[] = [
      { account: { ...checking, currentBalance: { number: "110", currency: "USD" } }, ticked: true, typed: "Plaid Checking" },
      { account: saving, ticked: true, typed: "Plaid Saving" },
      { account: card, ticked: false, typed: "Plaid Credit Card" }
    ];
    const result = await addToChart(rows, "2026-01-01", [{ name: "Assets:Cash", closedOn: null, currencies: ["EUR"] }], ask, (error) => (error as Error).message);
    expect(result.opened).toEqual({ checking: "Assets:Plaid-Checking" });
    expect(result.refused.map(({ row, message }) => [row.account.accountId, message])).toEqual([["saving", "account already open"]]);
    expect(asked.map((variables) => [variables.name, variables.date, variables.currencies])).toEqual([
      ["Assets:Plaid-Checking", "2026-01-01", ["USD"]],
      ["Assets:Plaid-Saving", "2026-01-01", ["EUR"]]
    ]);
    const metadata = asked[0].metadata as { key: string; value: string }[];
    expect(metadata.filter((entry) => entry.key !== "ui-id")).toEqual([
      { key: "ui-name", value: "Plaid Checking" },
      { key: "ui-type", value: "bank" },
      { key: "ui-detail-type", value: "Checking" }
    ]);
  });
});
