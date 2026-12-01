import { describe, expect, test } from "bun:test";

import { GlNodeError } from "@/lib/gl-node/client";
import type { LedgerRequest } from "@/lib/gl-node/use-ledger-query";
import { bankPage, countText, dateFilterStart, matching, pendingRows, postedRows, selectionSummary, spentAndReceived, waitingCounts, type InboxEntry } from "@/lib/banking/inbox";
import { INBOX_PAGE_SIZE, loadBanking } from "@/lib/banking/inbox-load";

const usd = (number: string) => ({ number, currency: "USD" });

function entry(transactionId: string, number: string, extra: Partial<InboxEntry> = {}): InboxEntry {
  return { transactionId, itemId: "item", accountId: "checking", accountName: "Plaid Checking", accountMask: "0000", ledgerAccount: "Assets:Bank:Checking", date: "2026-09-08", amount: usd(number), payee: "Starbucks", description: "STARBUCKS 123", category: null, ...extra };
}

describe("the inbox's rows", () => {
  test("spent and received from the sign; counts per bank account, 99+ at most", () => {
    expect(spentAndReceived(usd("-4.33"))).toEqual({ spent: usd("4.33"), received: null });
    expect(spentAndReceived(usd("500"))).toEqual({ spent: null, received: usd("500") });
    expect(waitingCounts([entry("a", "-1"), entry("b", "-2"), entry("c", "3", { accountId: "saving" })])).toEqual(new Map([["item:checking", 2], ["item:saving", 1]]));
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
    const rows = pendingRows([entry("chosen", "-1"), entry("memo-only", "-2")], { chosen: { account: "Expenses:Meals", memo: "" }, "memo-only": { account: "", memo: "Lunch" } });
    expect(rows.map((row) => row.categorized)).toEqual([true, false]);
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
  test("the account's entries booked from the feed, newest first, with the account on the other side", () => {
    const booked = (txid: string, date: string, links: string[], others: [string, string][]) => ({
      txid,
      date,
      payee: "FUN",
      narration: "SparkFun",
      links,
      postings: [{ account: "Assets:Bank:Checking", amount: usd("-89.4") }, ...others.map(([account, number]) => ({ account, amount: usd(number) }))]
    });
    const rows = postedRows(
      [booked("first", "2026-09-07", ["plaid-1"], [["Expenses:Office", "89.4"]]), booked("hand", "2026-09-08", [], [["Expenses:Office", "89.4"]]), booked("split", "2026-09-09", ["plaid-2"], [["Expenses:Office", "50"], ["Expenses:Meals", "39.4"]])],
      "Assets:Bank:Checking"
    );
    expect(rows.map((row) => [row.txid, row.other, row.amount])).toEqual([
      ["split", null, [usd("-89.4")]],
      ["first", "Expenses:Office", [usd("-89.4")]]
    ]);
  });
});

describe("loadBanking", () => {
  const figures = { connectedBanks: [], accounts: [], balanceSheet: { exact: true, assets: [], liabilities: [] } };

  test("one request when the inbox fits a page; its other pages, seven to a request, when it doesn't", async () => {
    const sent: LedgerRequest[] = [];
    const total = INBOX_PAGE_SIZE * 2 + 5;
    const send = async (requests: LedgerRequest[]) => {
      sent.push(...requests);
      if (requests[0].operation.includes("query BankingWithInbox")) return [{ ...figures, bankInbox: { total, transactions: Array.from({ length: INBOX_PAGE_SIZE }, (unused, index) => entry(String(index), "-1")) } }];
      return requests.map((request) => {
        const answer: Record<string, unknown> = {};
        for (let index = 0; `offset${index}` in request.variables; index += 1) {
          const offset = request.variables[`offset${index}`] as number;
          answer[`field${index}`] = { total, transactions: Array.from({ length: Math.min(INBOX_PAGE_SIZE, total - offset) }, (unused, position) => entry(String(offset + position), "-1")) };
        }
        return answer;
      });
    };
    const loaded = await loadBanking(send, "2026-11-29");
    expect(loaded.inbox).toHaveLength(total);
    expect(loaded.inbox?.at(-1)?.transactionId).toBe(String(total - 1));
    expect(sent).toHaveLength(2);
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
