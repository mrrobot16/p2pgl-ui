import { BankFeedEntriesDocument, type BankFeedEntriesQuery } from "@/graphql/generated/ledger/bank-inbox";
import { IgnoredPageFiguresFragmentDoc, InboxPageFiguresFragmentDoc, type IgnoredPageFiguresFragment, type InboxPageFiguresFragment } from "@/graphql/generated/ledger/banking";
import type { InboxEntry } from "@/lib/banking/inbox";
import { INBOX_PAGE_SIZE } from "@/lib/banking/inbox-load";
import { aliasedAnswers, aliasedRequests, type AliasedField } from "@/lib/gl-node/aliased-requests";
import type { LedgerSend } from "@/lib/gl-node/use-ledger-load";

// The inbox's own loads, past the screen's one request: in the inbox's code,
// which comes in a file of its own (the performance skill), not the page's.

/**
 * Feed entries asked for per page: gl-node's most (`MAXIMUM_JOURNAL_LIMIT`).
 * With the Posted tab's fields (the bank's change's six since 0.10.0, a
 * line's keys' three for its project) a page weighs
 * `rows / 100 × (1 + 20)` = 2,100 of a request's 4,096
 * (`journal_complexity`), one page a request.
 */
export const FEED_PAGE_SIZE = 10_000;

/** A bank account, as gl-node's inbox and excluded list are asked for one. */
export type BankAccountKey = { itemId: string; accountId: string };

const ACCOUNT_INBOX_PAGES: AliasedField<InboxPageFiguresFragment> = {
  operationName: "BankAccountInboxPages",
  field: "bankInbox",
  fragment: InboxPageFiguresFragmentDoc,
  arguments: [
    { name: "itemId", type: "String" },
    { name: "accountId", type: "String" },
    { name: "first", type: "Int!" },
    { name: "offset", type: "Int!" }
  ]
};

const EXCLUDED_PAGES: AliasedField<IgnoredPageFiguresFragment> = {
  operationName: "ExcludedBankTransactionPages",
  field: "ignoredBankTransactions",
  fragment: IgnoredPageFiguresFragmentDoc,
  arguments: [
    { name: "itemId", type: "String" },
    { name: "accountId", type: "String" },
    { name: "first", type: "Int!" },
    { name: "offset", type: "Int!" }
  ]
};

/**
 * Every page of a field asked for one bank account: the first alone, for
 * its total, then the rest together, seven to a request.
 */
async function allPages<Page extends { total: number }>(send: LedgerSend, field: AliasedField<Page>, account: BankAccountKey): Promise<Page[]> {
  const [first] = aliasedAnswers<Page>(await send(aliasedRequests(field, [{ ...account, first: INBOX_PAGE_SIZE, offset: 0 }])));
  const askings = [];
  for (let offset = INBOX_PAGE_SIZE; offset < first.total; offset += INBOX_PAGE_SIZE) askings.push({ ...account, first: INBOX_PAGE_SIZE, offset });
  if (askings.length === 0) return [first];
  return [first, ...aliasedAnswers<Page>(await send(aliasedRequests(field, askings)))];
}

/**
 * One bank account's waiting transactions, oldest first: for an inbox
 * longer than the screen's first page. `asked` is the account as JSON, or
 * `null` when the first page was the whole inbox (nothing is asked).
 */
export async function loadAccountInbox(send: LedgerSend, asked: string): Promise<InboxEntry[] | null> {
  const account = JSON.parse(asked) as BankAccountKey | null;
  if (account === null) return null;
  return (await allPages(send, ACCOUNT_INBOX_PAGES, account)).flatMap((page) => page.transactions);
}

/** An excluded transaction: its id, and the transaction as it waited (null when gl-node kept none). */
export type ExcludedEntry = IgnoredPageFiguresFragment["transactions"][number];

/** One bank account's excluded transactions, the latest excluded first (gl-node's order). `asked` is the account as JSON. */
export async function loadExcluded(send: LedgerSend, asked: string): Promise<ExcludedEntry[]> {
  return (await allPages(send, EXCLUDED_PAGES, JSON.parse(asked) as BankAccountKey)).flatMap((page) => page.transactions);
}

/** An entry the feed booked, as the Posted tab shows it. */
export type FeedEntry = BankFeedEntriesQuery["journalPage"]["entries"][number];

/** What the feed booked to a ledger account, newest first: a page a request until gl-node's total. */
export async function loadFeedEntries(send: LedgerSend, account: string): Promise<FeedEntry[]> {
  const entries: FeedEntry[] = [];
  for (let offset = 0; ; offset += FEED_PAGE_SIZE) {
    const [answer] = (await send([{ operation: BankFeedEntriesDocument.toString(), variables: { account, limit: FEED_PAGE_SIZE, offset } }])) as [BankFeedEntriesQuery];
    entries.push(...answer.journalPage.entries);
    if (entries.length >= answer.journalPage.total || answer.journalPage.entries.length < FEED_PAGE_SIZE) return entries;
  }
}
