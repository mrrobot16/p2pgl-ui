import { describe, expect, test } from "bun:test";

import { waitingCounts } from "@/lib/banking/banks";
import { GlNodeError } from "@/lib/gl-node/client";
import type { LedgerRequest } from "@/lib/gl-node/use-ledger-query";
import { EMPTY_DRAFT, bankPage, classifyItem, countText, dateFilterStart, draftWithCategory, excludedRows, matching, pendingRows, postedRows, restoreMessage, selectionSummary, spentAndReceived, type InboxEntry } from "@/lib/banking/inbox";
import { INBOX_PAGE_SIZE, loadBanking } from "@/lib/banking/inbox-load";
import { FEED_PAGE_SIZE, loadAccountInbox, loadExcluded, loadFeedEntries } from "@/lib/banking/inbox-pages";
import type { BankChange } from "@/lib/transactions/bank-change";

const usd = (number: string) => ({ number, currency: "USD" });

function entry(transactionId: string, number: string, extra: Partial<InboxEntry> = {}): InboxEntry {
  return { transactionId, itemId: "item", accountId: "checking", accountName: "Plaid Checking", accountMask: "0000", ledgerAccount: "Assets:Bank:Checking", date: "2026-09-08", amount: usd(number), payee: "Starbucks", description: "STARBUCKS 123", category: null, ...extra };
}

describe("the inbox's rows", () => {
  test("spent and received from the sign; counts per bank account from gl-node, 99+ at most", () => {
    expect(spentAndReceived(usd("-4.33"))).toEqual({ spent: usd("4.33"), received: null });
    expect(spentAndReceived(usd("500"))).toEqual({ spent: null, received: usd("500") });
    const counts = waitingCounts([
      { itemId: "item", accountId: "checking", waiting: 1240 },
      { itemId: "item", accountId: "saving", waiting: 1 }
    ]);
    expect([counts.get("item:checking"), counts.get("item:saving"), counts.get("item:card")]).toEqual([1240, 1, undefined]);
    expect([countText(12), countText(100)]).toEqual(["12", "99+"]);
  });

  test("search looks at the payee and the description, any case; the date filters start where they say", () => {
    const today = new Date(2026, 10, 29);
    const rows = pendingRows([entry("a", "-1", { date: "2026-11-20" }), entry("b", "-2", { date: "2026-01-05", payee: "United Airlines", description: "UNITED 0123" })], {});
    expect(matching(rows, "united", "all", today).map((row) => row.entry.transactionId)).toEqual(["b"]);
    expect(matching(rows, "STARBUCKS", "last_30_days", today).map((row) => row.entry.transactionId)).toEqual(["a"]);
    expect([dateFilterStart("this_month", today), dateFilterStart("this_year", today), dateFilterStart("last_30_days", today)]).toEqual(["2026-11-01", "2026-01-01", "2026-10-30"]);
  });

  test("a category chosen this session counts as categorized", () => {
    const rows = pendingRows([entry("chosen", "-1"), entry("memo-only", "-2")], { chosen: { account: "Expenses:Meals", memo: "", project: "" }, "memo-only": { account: "", memo: "Lunch", project: "" } });
    expect(rows.map((row) => row.categorized)).toEqual([true, false]);
  });

  test("a draft's project stays on an income or expense category, and goes with any other", () => {
    const kitchen = { account: "Expenses:Materials", memo: "Tile", project: "kitchen-remodel" };
    expect(draftWithCategory(kitchen, "Income:Sales")).toEqual({ ...kitchen, account: "Income:Sales" });
    expect(draftWithCategory(kitchen, "Assets:Savings")).toEqual({ account: "Assets:Savings", memo: "Tile", project: "" });
    // No category: kept for the one chosen next.
    expect(draftWithCategory(kitchen, "")).toEqual({ ...kitchen, account: "" });
    expect(draftWithCategory(undefined, "Expenses:Meals")).toEqual({ ...EMPTY_DRAFT, account: "Expenses:Meals" });
  });

  test("a row is booked to its category; with a project, as a split of one line that carries it", () => {
    const tile = { transactionId: "tile", amount: { number: "-812.40", currency: "USD" } };
    expect(classifyItem(tile, { account: "Expenses:Materials", memo: " Tile ", project: "" })).toEqual({ transactionId: "tile", account: "Expenses:Materials", narration: "Tile" });
    expect(classifyItem(tile, { account: "Expenses:Materials", memo: "", project: "kitchen-remodel" })).toEqual({
      transactionId: "tile",
      // The bank's whole amount, in its sign.
      lines: [{ account: "Expenses:Materials", amount: "-812.40", metadata: [{ key: "ui-dim-project", value: "kitchen-remodel" }] }],
      narration: null
    });
    // A project kept on a category that takes none isn't sent.
    expect(classifyItem(tile, { account: "Assets:Savings", memo: "", project: "kitchen-remodel" })).toEqual({ transactionId: "tile", account: "Assets:Savings", narration: null });
  });

  test("50 to a page, with the pager's words", () => {
    const rows = Array.from({ length: 120 }, (unused, index) => index);
    expect(bankPage(rows, 3)).toMatchObject({ page: 3, pageCount: 3, range: "101-120 of 120" });
    expect(bankPage(rows, 9).page).toBe(3);
    expect(bankPage([], 1)).toMatchObject({ page: 1, pageCount: 1, range: "0 of 0" });
  });

  test("the selection bar: money out, money in, or both", () => {
    expect(selectionSummary([entry("a", "-1.50"), entry("b", "-2")])).toEqual({ label: "2 money out transactions", total: [usd("-3.5")] });
    expect(selectionSummary([entry("a", "500")])).toEqual({ label: "1 money in transaction", total: [usd("500")] });
    expect(selectionSummary([entry("a", "-1"), entry("b", "500")])).toEqual({ label: "2 transactions", total: null });
  });
});

describe("postedRows", () => {
  test("the feed's entries in gl-node's order (newest first), with the account on the other side, or Split, and what the bank did since", () => {
    const booked = (txid: string, date: string, others: [string, string][], bankChange: BankChange | null = null) => ({
      txid,
      date,
      payee: "FUN",
      narration: "SparkFun",
      bankChange,
      postings: [{ account: "Assets:Bank:Checking", amount: usd("-89.4") }, ...others.map(([account, number]) => ({ account, amount: usd(number) }))]
    });
    const rows = postedRows(
      [
        booked("split", "2026-09-09", [
          ["Expenses:Office", "50"],
          ["Expenses:Meals", "39.4"]
        ]),
        booked("first", "2026-09-07", [["Expenses:Office", "89.4"]], { kind: "REMOVED", date: null, amount: null })
      ],
      "Assets:Bank:Checking"
    );
    expect(rows.map((row) => [row.txid, row.other, row.amount, row.bankChange?.kind ?? null])).toEqual([
      ["split", null, [usd("-89.4")], null],
      ["first", "Expenses:Office", [usd("-89.4")], "REMOVED"]
    ]);
  });

  test("a row's projects: those its lines on the other side carry, each once, never the bank line's", () => {
    const project = (value: string) => [{ key: "ui-memo", value: "Paint" }, { key: "ui-dim-project", value }];
    const booked = (txid: string, others: { account: string; metadata?: { key: string; value: string }[] }[]) => ({
      txid,
      date: "2026-09-09",
      payee: "FUN",
      narration: null,
      bankChange: null,
      postings: [{ account: "Assets:Bank:Checking", amount: usd("-90"), metadata: project("never") }, ...others.map((other) => ({ ...other, amount: usd("30") }))]
    });
    const rows = postedRows(
      [
        booked("one", [{ account: "Expenses:Office", metadata: project("deck") }]),
        booked("split", [{ account: "Expenses:Office", metadata: project("deck") }, { account: "Expenses:Meals", metadata: project("attic") }, { account: "Expenses:Fees", metadata: project("deck") }, { account: "Expenses:Travel" }]),
        booked("none", [{ account: "Expenses:Office", metadata: project("") }])
      ],
      "Assets:Bank:Checking"
    );
    expect(rows.map((row) => row.projects)).toEqual([["deck"], ["deck", "attic"], []]);
  });
});

describe("Undo on Excluded", () => {
  test("says how many went back, how many couldn't, or that none did", () => {
    expect(restoreMessage(1, [])).toEqual({ variant: "success", title: "1 transaction moved back to Pending" });
    expect(restoreMessage(3, ["The bank inbox is full."])).toEqual({ variant: "success", title: "3 transactions moved back to Pending", description: "1 couldn't be moved back: The bank inbox is full." });
    expect(restoreMessage(0, ["The bank was disconnected.", "The bank was disconnected."])).toEqual({ variant: "error", title: "Nothing was moved back", description: "The bank was disconnected." });
    expect(restoreMessage(0, [])).toBeNull();
  });
});

describe("excludedRows", () => {
  test("in gl-node's order; one it kept no details of has nothing to search or show", () => {
    const rows = excludedRows([
      { transactionId: "late", transaction: entry("late", "-4.33") },
      { transactionId: "old", transaction: null }
    ]);
    expect(rows.map((row) => [row.transactionId, row.date, row.texts])).toEqual([
      ["late", "2026-09-08", ["Starbucks", "STARBUCKS 123"]],
      ["old", "", []]
    ]);
    expect(matching(rows, "starbucks", "all").map((row) => row.transactionId)).toEqual(["late"]);
  });
});

/** An answer to aliased pages of a list of `total` items: each alias's page from its `offset{n}` variable. */
function pagesAnswer(request: LedgerRequest, total: number, page: (offset: number, length: number) => unknown) {
  const answer: Record<string, unknown> = {};
  for (let index = 0; `offset${index}` in request.variables; index += 1) {
    const offset = request.variables[`offset${index}`] as number;
    answer[`field${index}`] = page(offset, Math.max(0, Math.min(INBOX_PAGE_SIZE, total - offset)));
  }
  return answer;
}

describe("one bank account's pages", () => {
  test("nothing is asked when the screen's first page was the whole inbox", async () => {
    const send = async (): Promise<unknown[]> => {
      throw new Error("asked");
    };
    expect(await loadAccountInbox(send, "null")).toBeNull();
  });

  test("an account's waiting transactions: the first page, then the rest together, seven to a request", async () => {
    const sent: LedgerRequest[][] = [];
    const total = INBOX_PAGE_SIZE * 8 + 3;
    const send = async (requests: LedgerRequest[]) => {
      sent.push(requests);
      return requests.map((request) => pagesAnswer(request, total, (offset, length) => ({ total, transactions: Array.from({ length }, (unused, position) => entry(String(offset + position), "-1")) })));
    };
    const entries = await loadAccountInbox(send, JSON.stringify({ itemId: "item", accountId: "checking" }));
    expect(entries).toHaveLength(total);
    expect(sent.map((requests) => requests.length)).toEqual([1, 2]);
    expect(sent[0][0].variables).toEqual({ itemId0: "item", accountId0: "checking", first0: INBOX_PAGE_SIZE, offset0: 0 });
  });

  test("an account's excluded transactions, as gl-node lists them", async () => {
    const send = async (requests: LedgerRequest[]) =>
      requests.map((request) => {
        expect(request.operation).toContain("ignoredBankTransactions(itemId: $itemId0, accountId: $accountId0");
        return pagesAnswer(request, 2, () => ({ total: 2, transactions: [{ transactionId: "a", itemId: "item", transaction: entry("a", "-1") }, { transactionId: "b", itemId: "item", transaction: null }] }));
      });
    expect((await loadExcluded(send, JSON.stringify({ itemId: "item", accountId: "checking" }))).map((excluded) => excluded.transactionId)).toEqual(["a", "b"]);
  });

  test("what the feed booked: a page a request until gl-node's total", async () => {
    const offsets: number[] = [];
    const total = FEED_PAGE_SIZE + 2;
    const send = async (requests: LedgerRequest[]) => {
      const offset = requests[0].variables.offset as number;
      offsets.push(offset);
      expect(requests[0].variables).toMatchObject({ account: "Assets:Bank:Checking", limit: FEED_PAGE_SIZE });
      const length = Math.min(FEED_PAGE_SIZE, total - offset);
      return [{ journalPage: { total, entries: Array.from({ length }, (unused, position) => ({ txid: String(offset + position), date: "2026-09-08", payee: null, narration: null, postings: [] })) } }];
    };
    expect(await loadFeedEntries(send, "Assets:Bank:Checking")).toHaveLength(total);
    expect(offsets).toEqual([0, FEED_PAGE_SIZE]);
  });
});

describe("loadBanking", () => {
  const figures = { connectedBanks: [], accounts: [], records: [], balanceSheet: { exact: true, assets: [], liabilities: [] } };

  test("one request, the inbox's first page with gl-node's counts; past a page, still one: the rest is asked per account", async () => {
    const waiting = [{ itemId: "item", accountId: "checking", waiting: 2 }];
    for (const total of [2, INBOX_PAGE_SIZE * 2 + 5]) {
      const sent: LedgerRequest[] = [];
      const length = Math.min(total, INBOX_PAGE_SIZE);
      const send = async (requests: LedgerRequest[]) => {
        sent.push(...requests);
        return [{ ...figures, bankInbox: { total, waitingByAccount: waiting, bankChanged: 3, transactions: Array.from({ length }, (unused, index) => entry(String(index), "-1")) } }];
      };
      const loaded = await loadBanking(send, "2026-11-29");
      expect(sent).toHaveLength(1);
      expect(sent[0].operation).toContain("waitingByAccount");
      expect(sent[0].operation).toContain("bankChanged");
      expect([loaded.inbox?.entries.length, loaded.inbox?.complete, loaded.inbox?.waiting, loaded.inbox?.bankChanged]).toEqual([length, total === length, waiting, 3]);
    }
  });

  test("a key that may not see the inbox: the screen's figures without it", async () => {
    const sent: string[] = [];
    const send = async (requests: LedgerRequest[]) => {
      sent.push(requests[0].operation);
      if (requests[0].operation.includes("bankInbox")) throw new GlNodeError("forbidden", "this key's role is read", { code: "FORBIDDEN" });
      return [figures];
    };
    expect(await loadBanking(send, "2026-11-29")).toEqual({ figures, inbox: null });
    expect(sent).toHaveLength(2);
  });

  test("a key me says may not read the inbox: one request, without it", async () => {
    const sent: string[] = [];
    const send = async (requests: LedgerRequest[]) => {
      sent.push(requests[0].operation);
      return [figures];
    };
    expect(await loadBanking(send, "2026-11-29", false)).toEqual({ figures, inbox: null });
    expect(sent).toHaveLength(1);
    expect(sent[0]).not.toContain("bankInbox");
  });
});
