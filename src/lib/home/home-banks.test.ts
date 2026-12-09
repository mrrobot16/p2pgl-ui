import { describe, expect, test } from "bun:test";

import { accountsTaking, homeBankAccounts, updatedText } from "@/lib/home/home-banks";

const account = (name: string, type: string | null = null, closedOn: string | null = null) => ({ name, openedOn: "2026-01-01", closedOn, currencies: ["USD"], metadata: type === null ? [] : [{ key: "ui-type", value: type }] });
const feedAccount = (accountId: string, ledgerAccount: string | null, number: string | null, balanceReadAt: string | null = null) => ({
  accountId,
  name: accountId,
  mask: null,
  type: "depository",
  subtype: null,
  ledgerAccount,
  importFrom: null,
  currentBalance: number === null ? null : { number, currency: "USD" },
  balanceReadAt
});

const ANSWER = {
  accounts: [
    account("Liabilities:Card", "credit-card"),
    account("Assets:Checking", "bank"),
    account("Assets:Feed"),
    account("Assets:Equipment", "fixed-asset"),
    account("Assets:Closed", "bank", "2026-02-01"),
    account("Expenses:Rent", "expenses")
  ],
  balanceSheet: {
    exact: true,
    assets: [{ account: "Assets:Checking", balances: [{ number: "100", currency: "USD" }] }],
    liabilities: [{ account: "Liabilities:Card", balances: [{ number: "-25", currency: "USD" }] }]
  },
  connectedBanks: [
    {
      itemId: "item",
      institutionName: "Bank",
      connectedOn: null,
      lastSyncedAt: "2026-12-08T10:00:00Z",
      lastErrorCode: null,
      lastNotice: null,
      accounts: [feedAccount("one", "Assets:Feed", "40", "2026-12-08T09:00:00Z"), feedAccount("two", "Assets:Feed", "2"), feedAccount("three", "Liabilities:Card", "-30"), feedAccount("four", null, "9")]
    }
  ],
  bankInbox: {
    waitingByAccount: [
      { itemId: "item", accountId: "one", waiting: 3 },
      { itemId: "item", accountId: "two", waiting: 4 }
    ]
  }
};

describe("homeBankAccounts", () => {
  test("open bank and card accounts, and those a bank imports to, by name", () => {
    expect(homeBankAccounts(ANSWER).map((each) => each.name)).toEqual(["Assets:Checking", "Assets:Feed", "Liabilities:Card"]);
  });

  test("the bank's balances as they came, the oldest reading, and everything waiting; what's owed is positive", () => {
    const [checking, feed, card] = homeBankAccounts(ANSWER);
    expect(checking).toEqual({ name: "Assets:Checking", label: "Assets › Checking", posted: [{ number: "100", currency: "USD" }], zeroCurrency: "USD", bank: null });
    expect(feed.posted).toEqual([]);
    expect(feed.bank).toEqual({
      balances: [
        { number: "40", currency: "USD" },
        { number: "2", currency: "USD" }
      ],
      updatedAt: "2026-12-08T09:00:00Z",
      needsLogin: false,
      waiting: 7
    });
    expect(card.posted).toEqual([{ number: "25", currency: "USD" }]);
    expect(card.bank?.balances).toEqual([{ number: "30", currency: "USD" }]);
    expect(card.bank?.waiting).toBe(0);
  });

  test("a key that can't see the inbox has no counts; a node without the banks, only the books", () => {
    expect(homeBankAccounts({ ...ANSWER, bankInbox: undefined })[1].bank?.waiting).toBeNull();
    const withoutBanks = homeBankAccounts({ ...ANSWER, connectedBanks: undefined, bankInbox: undefined });
    expect(withoutBanks.map((each) => [each.name, each.bank])).toEqual([
      ["Assets:Checking", null],
      ["Liabilities:Card", null]
    ]);
  });
});

test("a credit card takes an expense, but no check or deposit", () => {
  expect(accountsTaking("expense", ANSWER)).toEqual(["Assets:Checking", "Assets:Feed", "Liabilities:Card"]);
  expect(accountsTaking("check", ANSWER)).toEqual(["Assets:Checking", "Assets:Feed"]);
  expect(accountsTaking("deposit", ANSWER)).toEqual(["Assets:Checking", "Assets:Feed"]);
});

test("how long ago a balance was read", () => {
  const now = new Date("2026-12-08T12:00:00Z");
  expect(["2026-12-08T11:59:30Z", "2026-12-08T11:59:00Z", "2026-12-08T11:05:00Z", "2026-12-08T08:00:00Z", "2026-12-06T12:00:00Z"].map((time) => updatedText(time, now))).toEqual([
    "Updated just now",
    "Updated 1 minute ago",
    "Updated 55 minutes ago",
    "Updated 4 hours ago",
    "Updated 2 days ago"
  ]);
  expect(updatedText(null, now)).toBeNull();
  expect(updatedText("soon", now)).toBeNull();
});
