import {
  BankingDocument,
  BankingWithInboxDocument,
  InboxPageFiguresFragmentDoc,
  TransactionEntryFragmentDoc,
  type BankingFiguresFragment,
  type BankingQuery,
  type BankingWithInboxQuery,
  type InboxPageFiguresFragment,
  type TransactionEntryFragment
} from "@/graphql/generated/ledger";
import type { InboxEntry } from "@/lib/banking/inbox";
import { GlNodeError } from "@/lib/gl-node/client";
import { aliasedAnswers, aliasedRequests, type AliasedField } from "@/lib/gl-node/aliased-requests";
import type { LedgerSend } from "@/lib/gl-node/use-ledger-load";
import type { IsoDate } from "@/lib/reports/dates";

/** gl-node's largest inbox page (`MAXIMUM_PAGE`), the first of which comes with the screen's request. */
export const INBOX_PAGE_SIZE = 1000;

/** The entries asked for per journal page (gl-node's most). */
const POSTED_PAGE_SIZE = 10_000;

const INBOX_PAGES: AliasedField<InboxPageFiguresFragment> = {
  operationName: "BankInboxPages",
  field: "bankInbox",
  fragment: InboxPageFiguresFragmentDoc,
  arguments: [
    { name: "first", type: "Int!" },
    { name: "offset", type: "Int!" }
  ]
};

const ACCOUNT_JOURNAL: AliasedField<TransactionEntryFragment> = {
  operationName: "BankAccountEntries",
  field: "journal",
  fragment: TransactionEntryFragmentDoc,
  arguments: [
    { name: "account", type: "String!" },
    { name: "limit", type: "Int!" },
    { name: "offset", type: "Int!" }
  ]
};

/** What the Bank transactions screen shows: its banks and accounts, and the inbox; null when the key may not see the inbox. */
export type BankingData = { figures: BankingFiguresFragment; inbox: InboxEntry[] | null };

/**
 * The screen's one request: the banks, accounts and balances, with the
 * inbox's first page when `me` says the key may read it. A refusal that
 * still comes (a role changed since) is the whole request's, so the screen
 * asks again without the inbox. An inbox past one page brings its other
 * pages, seven to a request.
 */
export async function loadBanking(send: LedgerSend, at: IsoDate, withInbox = true): Promise<BankingData> {
  if (!withInbox) {
    const [withoutInbox] = (await send([{ operation: BankingDocument.toString(), variables: { at } }])) as [BankingQuery];
    return { figures: withoutInbox, inbox: null };
  }
  let answer: BankingWithInboxQuery;
  try {
    [answer] = (await send([{ operation: BankingWithInboxDocument.toString(), variables: { at } }])) as [BankingWithInboxQuery];
  } catch (error) {
    if (!(error instanceof GlNodeError && error.kind === "forbidden")) throw error;
    const [withoutInbox] = (await send([{ operation: BankingDocument.toString(), variables: { at } }])) as [BankingQuery];
    return { figures: withoutInbox, inbox: null };
  }
  const { bankInbox, ...figures } = answer;
  const inbox = [...bankInbox.transactions];
  if (bankInbox.total > inbox.length) {
    const askings = [];
    for (let offset = inbox.length; offset < bankInbox.total; offset += INBOX_PAGE_SIZE) askings.push({ first: INBOX_PAGE_SIZE, offset });
    for (const page of aliasedAnswers<InboxPageFiguresFragment>(await send(aliasedRequests(INBOX_PAGES, askings)))) inbox.push(...page.transactions);
  }
  return { figures, inbox };
}

/** Every entry of a ledger account, oldest first, for the Posted tab: a page a request until one comes back short. */
export async function loadAccountEntries(send: LedgerSend, account: string): Promise<TransactionEntryFragment[]> {
  const entries: TransactionEntryFragment[] = [];
  for (let offset = 0; ; offset += POSTED_PAGE_SIZE) {
    const [page] = aliasedAnswers<TransactionEntryFragment[]>(await send(aliasedRequests(ACCOUNT_JOURNAL, [{ account, limit: POSTED_PAGE_SIZE, offset }])));
    entries.push(...page);
    if (page.length < POSTED_PAGE_SIZE) return entries;
  }
}
