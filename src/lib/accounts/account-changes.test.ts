import { describe, expect, test } from "bun:test";

import { NO_NAMES } from "@/lib/accounts/account-display";
import { inactiveRefusal, openingDay, openNewAccount, OPENING_BALANCE_EQUITY, type LedgerAsk } from "@/lib/accounts/account-changes";
import { accountDetails, detailChanges, newAccountMetadata, NO_DETAILS } from "@/lib/accounts/account-details";
import { accountNameProblem, fullAccountName, isCurrencyCode, mostUsedCurrency, nameSegment } from "@/lib/accounts/account-names";
import { accountType, typesUnder } from "@/lib/accounts/account-types";

const usd = (number: string) => ({ number, currency: "USD" });

describe("an account's name", () => {
  test("made once from what's typed: accents dropped, other runs a hyphen, a capital first", () => {
    expect(nameSegment("Office Supplies")).toBe("Office-Supplies");
    expect(nameSegment("  café & bar  ")).toBe("Cafe-bar");
    expect(nameSegment("401(k) match")).toBe("401-k-match");
    expect(fullAccountName("Expenses", "Office Supplies")).toBe("Expenses:Office-Supplies");
    expect(fullAccountName("Assets:Bank", "Main")).toBe("Assets:Bank:Main");
  });

  test("refused when empty, without letters or digits, or taken (closed ones too)", () => {
    const taken = new Set(["Expenses:Office-Supplies"]);
    expect(accountNameProblem(" ", "", taken)).toBe("Enter the account's name.");
    expect(accountNameProblem("&&", fullAccountName("Expenses", "&&"), taken)).toBe("Use letters or digits in the name.");
    expect(accountNameProblem("office supplies", "Expenses:Office-Supplies", taken)).toBe("There's already an account in the books as Expenses:Office-Supplies.");
    // Only the case differs: taken all the same.
    expect(accountNameProblem("office supplies", fullAccountName("Expenses", "office supplies"), taken)).toBe("There's already an account in the books as Expenses:Office-Supplies.");
    expect(accountNameProblem("Rent", "Expenses:Rent", taken)).toBeNull();
  });

  test("currency codes as Beancount takes them, and the most used one", () => {
    expect(["USD", "CAD", "VACHR", "BTC.X"].every(isCurrencyCode)).toBe(true);
    expect(["usd", "U", "1USD", "US-"].some(isCurrencyCode)).toBe(false);
    expect(mostUsedCurrency([])).toBe("USD");
    expect(mostUsedCurrency([{ currencies: ["EUR"] }, { currencies: ["EUR", "USD"] }, { currencies: ["USD"], closedOn: "2026-01-01" }])).toBe("EUR");
  });
});

describe("account types and details", () => {
  test("a type decides the root; Edit offers the types of the same root", () => {
    expect(accountType("credit-card")?.root).toBe("Liabilities");
    expect(accountType("cost-of-goods-sold")?.root).toBe("Expenses");
    expect(accountType("nonsense")).toBeNull();
    expect(typesUnder("Income").map((type) => type.label)).toEqual(["Income", "Other Income"]);
  });

  test("kept in ui- metadata, read back, and only what changed is sent", () => {
    const details = { type: "bank" as const, detailType: "Checking", description: " Main account ", cashFlow: null, name: " Main & Co " };
    expect(newAccountMetadata("id-1", details)).toEqual([
      { key: "ui-id", value: "id-1" },
      { key: "ui-name", value: "Main & Co" },
      { key: "ui-type", value: "bank" },
      { key: "ui-detail-type", value: "Checking" },
      { key: "ui-description", value: "Main account" }
    ]);
    expect(accountDetails(newAccountMetadata("id-1", details))).toEqual({ ...details, description: "Main account", name: "Main & Co" });
    expect(detailChanges(accountDetails([]), { type: "bank", detailType: "Savings", description: "", cashFlow: null, name: null })).toEqual([
      { key: "ui-type", value: "bank" },
      { key: "ui-detail-type", value: "Savings" }
    ]);
    expect(detailChanges({ type: "bank", detailType: "Savings", description: "Old", cashFlow: null, name: null }, { type: "bank", detailType: "Savings", description: " ", cashFlow: null, name: null })).toEqual([{ key: "ui-description", value: "" }]);
    // A new name is sent; an emptied one never is: the account keeps the one it shows.
    expect(detailChanges({ ...NO_DETAILS, name: "Petty Cash" }, { ...NO_DETAILS, name: " Till " })).toEqual([{ key: "ui-name", value: "Till" }]);
    expect(detailChanges({ ...NO_DETAILS, name: "Petty Cash" }, { ...NO_DETAILS, name: " " })).toEqual([]);
  });
});

function recordingAsk(refuseAt: number | null = null) {
  const sent: { operation: string; variables: Record<string, unknown> }[] = [];
  const ask: LedgerAsk = async (operation, variables) => {
    sent.push({ operation, variables });
    if (refuseAt !== null && sent.length === refuseAt) throw new Error("refused");
    return {};
  };
  return { ask, sent };
}

const newAccount = (fullName: string, opening: string | null) => ({
  fullName,
  asOf: "2026-03-01",
  currencies: ["USD"],
  details: NO_DETAILS,
  openingBalance: opening === null ? null : usd(opening)
});

describe("openNewAccount", () => {
  let count = 0;
  const identifier = () => `id-${(count += 1)}`;
  const describe = () => "gl-node said no.";

  test("opens it on As of; no opening balance, nothing else", async () => {
    const { ask, sent } = recordingAsk();
    expect(await openNewAccount(ask, newAccount("Expenses:Rent", null), new Set(), identifier, describe)).toEqual({ ok: true });
    expect(sent).toHaveLength(1);
    expect(sent[0].variables).toMatchObject({ name: "Expenses:Rent", date: "2026-03-01", currencies: ["USD"] });
  });

  test("an opening balance: Opening Balance Equity opened when missing, then the entry on As of", async () => {
    const { ask, sent } = recordingAsk();
    expect(await openNewAccount(ask, newAccount("Liabilities:Card", "500.00"), new Set(), identifier, describe)).toEqual({ ok: true });
    expect(sent.map((each) => each.variables.name ?? "entry")).toEqual(["Liabilities:Card", OPENING_BALANCE_EQUITY, "entry"]);
    // What's owed on a card is a credit.
    expect(sent[2].variables).toEqual({
      input: {
        date: "2026-03-01",
        narration: "Opening balance",
        postings: [
          { account: "Liabilities:Card", amount: usd("-500") },
          { account: OPENING_BALANCE_EQUITY, amount: usd("500") }
        ]
      }
    });
  });

  test("an asset's opening balance is a debit; Opening Balance Equity isn't opened twice", async () => {
    const { ask, sent } = recordingAsk();
    await openNewAccount(ask, newAccount("Assets:Bank:Main", "50.00"), new Set([OPENING_BALANCE_EQUITY]), identifier, describe);
    expect(sent).toHaveLength(2);
    expect((sent[1].variables.input as { postings: unknown[] }).postings[0]).toEqual({ account: "Assets:Bank:Main", amount: usd("50.00") });
  });

  test("any currency is sent as none; refusals say what happened", async () => {
    const { ask, sent } = recordingAsk(1);
    expect(await openNewAccount(ask, { ...newAccount("Expenses:Rent", null), currencies: [] }, new Set(), identifier, describe)).toEqual({ ok: false, opened: false, message: "gl-node said no." });
    expect(sent[0].variables.currencies).toBeNull();
    const second = recordingAsk(2);
    expect(await openNewAccount(second.ask, newAccount("Assets:Bank:Main", "50.00"), new Set([OPENING_BALANCE_EQUITY]), identifier, describe)).toEqual({
      ok: false,
      opened: true,
      message: "Main was opened, but its opening balance wasn't booked: gl-node said no. Enter it as a journal entry."
    });
  });
});

describe("inactiveRefusal", () => {
  test("a balance sheet account holding money, shown as the chart shows it", () => {
    expect(inactiveRefusal("Assets:Bank", [usd("1150.00")], [], NO_NAMES)).toBe("Bank still holds $1,150.00. Move it to another account first.");
    expect(inactiveRefusal("Liabilities:Card", [usd("-40.25"), { number: "0", currency: "EUR" }], [], NO_NAMES)).toBe("Card still holds $40.25. Move it to another account first.");
  });

  test("one with open subaccounts; otherwise none (income and expenses don't hold money)", () => {
    expect(inactiveRefusal("Assets:Bank", [], ["Assets:Bank:Main"], NO_NAMES)).toBe("Make its subaccounts inactive first.");
    expect(inactiveRefusal("Expenses:Office", [usd("70")], ["Expenses:Office-Supplies"], NO_NAMES)).toBeNull();
    expect(inactiveRefusal("Assets:Bank", [usd("0")], ["Assets:Banking"], NO_NAMES)).toBeNull();
  });
});

describe("the day a new account opens", () => {
  test("a balance sheet account on As of; income and expense accounts on January 1, 1970, for entries however old", () => {
    expect(["Assets", "Liabilities", "Equity", "Income", "Expenses"].map((root) => openingDay(root, "2026-12-02"))).toEqual(["2026-12-02", "2026-12-02", "2026-12-02", "1970-01-01", "1970-01-01"]);
  });
});
