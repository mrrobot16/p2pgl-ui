import { describe, expect, test } from "bun:test";

import { balanceReadText, bankBalanceShown } from "@/lib/banking/bank-balance";
import { bankAccountKind, bankAccountLabel, bankCards, byWaiting, cardKey, draftsOf, inKeptOrder, importTargets, mappingChanges, needsLogin, postedBalances, type ConnectedBank } from "@/lib/banking/banks";

const usd = (number: string) => ({ number, currency: "USD" });

const bank: ConnectedBank = {
  itemId: "item-1",
  institutionName: "First Platypus Bank",
  connectedOn: "2026-11-29",
  lastSyncedAt: null,
  lastErrorCode: null,
  lastNotice: null,
  accounts: [
    { accountId: "checking", name: "Plaid Checking", mask: "0000", type: "depository", subtype: "checking", ledgerAccount: "Assets:Bank:Checking", importFrom: null, currentBalance: usd("110"), balanceReadAt: "2026-12-01T20:04:00Z" },
    { accountId: "card", name: "Plaid Credit Card", mask: "3333", type: "credit", subtype: "credit card", ledgerAccount: "Liabilities:Card:Visa", importFrom: "2026-01-01", currentBalance: usd("-410"), balanceReadAt: "2026-12-01T20:04:00Z" },
    { accountId: "saving", name: "Plaid Saving", mask: "1111", type: "depository", subtype: "savings", ledgerAccount: null, importFrom: null, currentBalance: null, balanceReadAt: null }
  ]
};

describe("a connected bank", () => {
  test("its accounts as Plaid shows them", () => {
    expect(bankAccountLabel(bank.accounts[0])).toBe("Plaid Checking ••0000");
    expect(bankAccountLabel({ name: "Wallet", mask: null })).toBe("Wallet");
    expect(bankAccountKind(bank.accounts[1])).toBe("Credit card");
    expect(bankAccountKind({ type: "loan", subtype: null })).toBe("Loan");
    expect(bankAccountKind({ type: "depository", subtype: "cd" })).toBe("CD");
    expect(bankAccountKind({ type: "depository", subtype: "money market" })).toBe("Money market");
  });

  test("needs logging in again after a refused login or a consent notice", () => {
    expect(needsLogin(bank)).toBe(false);
    expect(needsLogin({ lastErrorCode: "ITEM_LOGIN_REQUIRED", lastNotice: null })).toBe(true);
    expect(needsLogin({ lastErrorCode: null, lastNotice: "PENDING_EXPIRATION" })).toBe(true);
    expect(needsLogin({ lastErrorCode: "INSTITUTION_DOWN", lastNotice: null })).toBe(false);
  });
});

describe("bankCards", () => {
  const balances = postedBalances({ exact: true, assets: [{ account: "Assets:Bank:Checking", balances: [usd("800.00")] }], liabilities: [{ account: "Liabilities:Card:Visa", balances: [usd("-40.25")] }] });

  test("the most waiting first; a tie or no counts keeps the bank and account order; a kept order holds, a new card after it", () => {
    const savings = { ...bank.accounts[0], accountId: "savings", name: "Plaid Saving", mask: "1111", ledgerAccount: "Assets:Bank:Savings" };
    const cards = bankCards([{ ...bank, accounts: [...bank.accounts, savings] }], balances);
    const labels = (shown: { accountLabel: string }[]) => shown.map((card) => card.accountLabel);
    expect(labels(cards)).toEqual(["Plaid Checking ••0000", "Plaid Credit Card ••3333", "Plaid Saving ••1111"]);
    const counts = new Map([
      ["item-1:card", 12],
      ["item-1:savings", 3],
      ["item-1:checking", 3]
    ]);
    expect(labels(byWaiting(cards, counts))).toEqual(["Plaid Credit Card ••3333", "Plaid Checking ••0000", "Plaid Saving ••1111"]);
    expect(labels(byWaiting(cards, null))).toEqual(labels(cards));
    expect(labels(inKeptOrder(cards, ["item-1:savings", "item-1:checking"]))).toEqual(["Plaid Saving ••1111", "Plaid Checking ••0000", "Plaid Credit Card ••3333"]);
    expect(cardKey(cards[0])).toBe("item-1:checking");
  });

  test("a card per account chosen to import, liabilities shown positive; none for an account not chosen", () => {
    const cards = bankCards([bank], balances);
    expect(cards.map((card) => [card.ledgerAccount, card.accountLabel, card.credit, card.posted])).toEqual([
      ["Assets:Bank:Checking", "Plaid Checking ••0000", false, [usd("800.00")]],
      ["Liabilities:Card:Visa", "Plaid Credit Card ••3333", true, [usd("40.25")]]
    ]);
  });

  test("an account with nothing posted yet shows an empty balance in its one currency; a bank needing a login marks its cards", () => {
    const cards = bankCards([{ ...bank, lastErrorCode: "ITEM_LOGIN_REQUIRED" }], new Map(), [
      { name: "Assets:Bank:Checking", openedOn: "2026-01-01", closedOn: null, currencies: ["USD"], metadata: [] },
      { name: "Liabilities:Card:Visa", openedOn: "2026-01-01", closedOn: null, currencies: [], metadata: [] }
    ]);
    expect(cards[0].posted).toEqual([]);
    expect(cards.map((card) => card.zeroCurrency)).toEqual(["USD", null]);
    expect(cards.every((card) => card.needsLogin)).toBe(true);
  });

  test("the bank's own balance, a card's owed shown positive as Posted is; none until Plaid has sent one", () => {
    const cards = bankCards([bank], balances);
    expect(cards.map((card) => [card.bankBalance, card.balanceReadAt])).toEqual([
      [usd("110"), "2026-12-01T20:04:00Z"],
      [usd("410"), "2026-12-01T20:04:00Z"]
    ]);
    expect(bankBalanceShown(null, "Assets:Bank:Checking")).toBeNull();
    expect(bankBalanceShown(usd("-25.50"), "Assets:Bank:Checking")).toEqual(usd("-25.50"));
    expect(bankBalanceShown(usd("-25.50"), "Liabilities")).toEqual(usd("25.5"));
  });

  test("when it was read, for its hover, in the browser's time", () => {
    const read = new Date(2026, 11, 1, 15, 4).toISOString();
    expect(balanceReadText(read, "First Platypus Bank")).toBe("As of 12/01/2026, 3:04 PM, from First Platypus Bank");
    expect(balanceReadText(null, "First Platypus Bank")).toBeNull();
    expect(balanceReadText("not a time", "First Platypus Bank")).toBeNull();
  });
});

describe("the panel", () => {
  test("imports to the open Assets and Liabilities accounts", () => {
    expect(
      importTargets([
        { name: "Liabilities:Card:Visa", closedOn: null },
        { name: "Assets:Bank:Checking", closedOn: null },
        { name: "Assets:Old", closedOn: "2026-06-30" },
        { name: "Expenses:Uncategorized", closedOn: null }
      ])
    ).toEqual(["Assets:Bank:Checking", "Liabilities:Card:Visa"]);
  });

  test("Save sends a map for a new choice or date, an unmap for one stopped, nothing for one left alone", () => {
    const drafts = draftsOf(bank);
    expect(mappingChanges(bank, drafts)).toEqual([]);
    expect(
      mappingChanges(bank, {
        ...drafts,
        checking: { ledgerAccount: "Assets:Bank:Checking", importFrom: "2026-03-01" },
        card: { ledgerAccount: "", importFrom: "2026-01-01" },
        saving: { ledgerAccount: "Assets:Bank:Savings", importFrom: "" }
      })
    ).toEqual([
      { kind: "map", accountId: "checking", ledgerAccount: "Assets:Bank:Checking", importFrom: "2026-03-01" },
      { kind: "unmap", accountId: "card" },
      { kind: "map", accountId: "saving", ledgerAccount: "Assets:Bank:Savings", importFrom: null }
    ]);
  });
});
