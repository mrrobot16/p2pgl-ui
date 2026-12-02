import { TransactionEntryFragmentDoc, type TransactionEntryFragment } from "@/graphql/generated/ledger/transactions";
import { aliasedAnswers, aliasedRequests, type AliasedField } from "@/lib/gl-node/aliased-requests";
import type { LedgerSend } from "@/lib/gl-node/use-ledger-load";
import type { IsoDate } from "@/lib/reports/dates";

/**
 * Entries asked for per page: gl-node's most (`MAXIMUM_JOURNAL_LIMIT`). With
 * every field the list and its dialog show, a page costs `rows / 100 × (1 +
 * the fields' 22)` = 2,300 of a request's 4,096 (`journal_complexity`), so a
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
    { name: "limit", type: "Int!" },
    { name: "offset", type: "Int!" }
  ]
};

/** The days the list covers, both ends included; gl-node takes `0001-01-01` and `9999-12-31` for open ends. */
export type JournalRange = { from: IsoDate; to: IsoDate };

/**
 * Every entry in the range, oldest first as gl-node lists them: a page a
 * request, until one comes back short.
 */
export async function loadJournalRange(send: LedgerSend, range: JournalRange): Promise<TransactionEntryFragment[]> {
  const entries: TransactionEntryFragment[] = [];
  for (let offset = 0; ; offset += LIST_PAGE_SIZE) {
    const [page] = aliasedAnswers<TransactionEntryFragment[]>(await send(aliasedRequests(JOURNAL_RANGE, [{ from: range.from, to: range.to, limit: LIST_PAGE_SIZE, offset }])));
    entries.push(...page);
    if (page.length < LIST_PAGE_SIZE) return entries;
  }
}
