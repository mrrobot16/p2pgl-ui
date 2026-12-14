import { TransactionAccountNamesDocument, TransactionEntryFragmentDoc, TransactionsPageDocument, type TransactionAccountNamesQuery, type TransactionEntryFragment, type TransactionsPageQuery } from "@/graphql/generated/ledger/transactions";
import { accountNames, type AccountNames } from "@/lib/accounts/account-display";
import { aliasedAnswers, aliasedRequests, type AliasedField } from "@/lib/gl-node/aliased-requests";
import type { LedgerSend } from "@/lib/gl-node/use-ledger-load";
import type { IsoDate } from "@/lib/reports/dates";

/**
 * Entries asked for per page: gl-node's most (`MAXIMUM_JOURNAL_LIMIT`). With
 * every field the list and its dialog show, a page costs `rows / 100 × (1 +
 * the fields' 25)` = 2,600 of a request's 4,096 (`journal_complexity`), so a
 * request asks for one page, and most ranges are one request.
 */
export const LIST_PAGE_SIZE = 10_000;

const JOURNAL_RANGE: AliasedField<TransactionEntryFragment> = {
  operationName: "TransactionsInRange",
  field: "journal",
  fragment: TransactionEntryFragmentDoc,
  arguments: [
    { name: "from", type: "Date" },
    { name: "to", type: "Date" },
    { name: "bankChanged", type: "Boolean!" },
    { name: "newestFirst", type: "Boolean!" },
    { name: "limit", type: "Int!" },
    { name: "offset", type: "Int!" }
  ]
};

/**
 * The days the list covers, both ends included; gl-node takes `0001-01-01`
 * and `9999-12-31` for open ends. `bankChanged`: only the entries the bank
 * changed or withdrew since they were booked (gl-node 0.10.0, *Changed by
 * bank*).
 */
export type JournalRange = { from: IsoDate; to: IsoDate; bankChanged: boolean };

/**
 * Every entry in the range, newest first in the order every node shares
 * (gl-node 0.7.0's `newestFirst`): a page a request, until one comes back
 * short. For the list's filter, which searches the whole range; the list
 * itself asks for one page at a time.
 */
export async function loadJournalRange(send: LedgerSend, range: JournalRange): Promise<TransactionEntryFragment[]> {
  const entries: TransactionEntryFragment[] = [];
  for (let offset = 0; ; offset += LIST_PAGE_SIZE) {
    const [page] = aliasedAnswers<TransactionEntryFragment[]>(await send(aliasedRequests(JOURNAL_RANGE, [{ from: range.from, to: range.to, bankChanged: range.bankChanged, newestFirst: true, limit: LIST_PAGE_SIZE, offset }])));
    entries.push(...page);
    if (page.length < LIST_PAGE_SIZE) return entries;
  }
}

/** A page of the list: where it starts in the range. */
export type ListPageAsked = { range: JournalRange; offset: number };

/** A page of the list, how many entries the range holds, and the names the accounts show. */
export type JournalListPage = TransactionsPageQuery["journalPage"] & { names: AccountNames };

/**
 * One page of 100 of the range, newest first, with gl-node's `total` for
 * the pager (gl-node 0.7.0, `journalPage`): the list's one request.
 */
export async function loadListPage(send: LedgerSend, asked: ListPageAsked, limit: number): Promise<JournalListPage> {
  const [answer] = (await send([{ operation: TransactionsPageDocument.toString(), variables: { from: asked.range.from, to: asked.range.to, bankChanged: asked.range.bankChanged, limit, offset: asked.offset } }])) as [TransactionsPageQuery];
  return { ...answer.journalPage, names: accountNames(answer.accounts) };
}

/** The names the accounts show, for the filter's whole range: asked beside its first page. */
export async function loadAccountNames(send: LedgerSend): Promise<AccountNames> {
  const [answer] = (await send([{ operation: TransactionAccountNamesDocument.toString(), variables: {} }])) as [TransactionAccountNamesQuery];
  return accountNames(answer.accounts);
}
