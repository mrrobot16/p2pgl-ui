import { BankingDocument, BankingWithInboxDocument, type BankingFiguresFragment, type BankingQuery, type BankingWithInboxQuery } from "@/graphql/generated/ledger/banking";
import type { InboxEntry } from "@/lib/banking/inbox";
import { GlNodeError } from "@/lib/gl-node/client";
import type { LedgerSend } from "@/lib/gl-node/use-ledger-load";
import type { IsoDate } from "@/lib/reports/dates";

/** gl-node's largest inbox page and excluded page (`MAXIMUM_PAGE`); the inbox's first comes with the screen's request. */
export const INBOX_PAGE_SIZE = 1000;

/** A bank account's waiting count, as gl-node gives it: an account it doesn't list has none. */
export type WaitingCount = { itemId: string; accountId: string; waiting: number };

/**
 * The inbox as the screen's request brought it: its first page, every
 * account's (`complete` when that's all of it), how many wait in each
 * bank account, exact whatever the page holds, and how many posted entries
 * the bank changed or withdrew since, of every bank (gl-node 0.10.0).
 */
export type BankingInbox = { entries: InboxEntry[]; complete: boolean; waiting: WaitingCount[]; bankChanged: number };

/** What the Bank transactions screen shows: its banks and accounts, and the inbox; null when the key may not see the inbox. */
export type BankingData = { figures: BankingFiguresFragment; inbox: BankingInbox | null };

/**
 * The screen's one request: the banks, accounts and balances, with the
 * inbox's first page and the counts when `me` says the key may read it. A
 * refusal that still comes (a role changed since) is the whole request's,
 * so the screen asks again without the inbox. Past one page, the other
 * pages aren't asked for here: the selected account's own are
 * (`loadAccountInbox`, src/lib/banking/inbox-pages.ts).
 */
export async function loadBanking(send: LedgerSend, at: IsoDate, withInbox = true): Promise<BankingData> {
  const withoutInbox = async (): Promise<BankingData> => {
    const [answer] = (await send([{ operation: BankingDocument.toString(), variables: { at } }])) as [BankingQuery];
    return { figures: answer, inbox: null };
  };
  if (!withInbox) return withoutInbox();
  let answer: BankingWithInboxQuery;
  try {
    [answer] = (await send([{ operation: BankingWithInboxDocument.toString(), variables: { at } }])) as [BankingWithInboxQuery];
  } catch (error) {
    if (!(error instanceof GlNodeError && error.kind === "forbidden")) throw error;
    return withoutInbox();
  }
  const { bankInbox, ...figures } = answer;
  return { figures, inbox: { entries: bankInbox.transactions, complete: bankInbox.total <= bankInbox.transactions.length, waiting: bankInbox.waitingByAccount, bankChanged: bankInbox.bankChanged } };
}
