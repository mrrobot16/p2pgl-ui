import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** A role, as the admin API names it. */
export type AccessRole =
  /** Everything, including managing people and keys. */
  | 'ADMIN'
  /** Reports, balances, the journal: nothing that changes anything. */
  | 'READ'
  /** Read, and enter transactions and manage accounts. */
  | 'WRITE';

/** Input for a monetary amount. */
export type AmountInput = {
  currency: string;
  number: string;
};

/** What a key is on this company. */
export type CallerRole =
  | 'ADMIN'
  /** The node's own key: everything, on every company of this node. */
  | 'OPERATOR'
  | 'READ'
  | 'WRITE';

/**
 * One transaction to book: the account it goes to (the other side of the
 * bank's), and the payee and narration when not Plaid's (an empty one
 * leaves it out).
 */
export type ClassifyInput = {
  account: string;
  narration?: string | null | undefined;
  payee?: string | null | undefined;
  transactionId: string;
};

/** One transaction to ignore, and why. */
export type IgnoreInput = {
  reason?: string | null | undefined;
  transactionId: string;
};

/** A metadata entry to write: a `ui-` key and its text (011 unit 3). */
export type MetadataInput = {
  key: string;
  value: string;
};

/**
 * Input for a single posting line.
 *
 * Exactly one posting per transaction may omit `amount` (I2 — elided posting).
 */
export type PostingInput = {
  account: string;
  amount?: AmountInput | null | undefined;
  cost?: AmountInput | null | undefined;
  /** The line's own metadata, by the rule an entry's follows (011 unit 4). */
  metadata?: Array<MetadataInput>;
  price?: AmountInput | null | undefined;
};

/** Input for creating a new journal entry (FR-1). */
export type TransactionInput = {
  date: string;
  /** `"*"` (complete) or `"!"` (incomplete). Defaults to `"*"`. */
  flag?: string;
  links?: Array<string>;
  /**
   * The entry's own metadata (011 unit 4): `ui-` keys, as on `openAccount`
   * (at most 100 characters, each once; a value of at most 1,000
   * characters, not empty, no control character). Part of the entry's
   * content, so of its txid.
   */
  metadata?: Array<MetadataInput>;
  narration?: string | null | undefined;
  payee?: string | null | undefined;
  /** At least 2 postings; exactly one may omit `amount` (I2). */
  postings: Array<PostingInput>;
  tags?: Array<string>;
};

export type OpenAccountMutationVariables = Exact<{
  name: string;
  date: string;
  currencies?: Array<string> | string | null | undefined;
  metadata?: Array<MetadataInput> | MetadataInput | null | undefined;
}>;


export type OpenAccountMutation = { openAccount: boolean };

export type UpdateAccountMutationVariables = Exact<{
  name: string;
  metadata: Array<MetadataInput> | MetadataInput;
}>;


export type UpdateAccountMutation = { updateAccount: boolean };

export type CloseAccountMutationVariables = Exact<{
  name: string;
  date: string;
}>;


export type CloseAccountMutation = { closeAccount: boolean };

export type BalanceSheetFiguresFragment = { at: string, exact: boolean, assets: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, liabilities: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, equity: Array<{ account: string, balances: Array<{ number: string, currency: string }> }> };

export type ConnectSandboxBankMutationVariables = Exact<{ [key: string]: never; }>;


export type ConnectSandboxBankMutation = { connectSandboxBank: { itemId: string, institutionName: string | null } };

export type FireSandboxWebhookMutationVariables = Exact<{
  itemId: string;
}>;


export type FireSandboxWebhookMutation = { fireSandboxWebhook: boolean };

export type ResetSandboxLoginMutationVariables = Exact<{
  itemId: string;
}>;


export type ResetSandboxLoginMutation = { resetSandboxLogin: boolean };

export type UpdateBankWebhooksMutationVariables = Exact<{ [key: string]: never; }>;


export type UpdateBankWebhooksMutation = { updateBankWebhooks: number };

export type BankingFiguresFragment = { connectedBanks: Array<{ itemId: string, institutionName: string | null, connectedOn: string | null, lastSyncedAt: string | null, lastErrorCode: string | null, lastNotice: string | null, accounts: Array<{ accountId: string, name: string, mask: string | null, type: string, subtype: string | null, ledgerAccount: string | null, importFrom: string | null }> }>, accounts: Array<{ name: string, closedOn: string | null, currencies: Array<string> }>, balanceSheet: { exact: boolean, assets: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, liabilities: Array<{ account: string, balances: Array<{ number: string, currency: string }> }> } };

export type InboxEntryFiguresFragment = { transactionId: string, itemId: string, accountId: string, accountName: string | null, accountMask: string | null, ledgerAccount: string | null, date: string, payee: string | null, description: string | null, category: string | null, amount: { number: string, currency: string } };

export type InboxPageFiguresFragment = { total: number, transactions: Array<{ transactionId: string, itemId: string, accountId: string, accountName: string | null, accountMask: string | null, ledgerAccount: string | null, date: string, payee: string | null, description: string | null, category: string | null, amount: { number: string, currency: string } }> };

export type BankingWithInboxQueryVariables = Exact<{
  at: string;
}>;


export type BankingWithInboxQuery = { bankInbox: { total: number, transactions: Array<{ transactionId: string, itemId: string, accountId: string, accountName: string | null, accountMask: string | null, ledgerAccount: string | null, date: string, payee: string | null, description: string | null, category: string | null, amount: { number: string, currency: string } }> }, connectedBanks: Array<{ itemId: string, institutionName: string | null, connectedOn: string | null, lastSyncedAt: string | null, lastErrorCode: string | null, lastNotice: string | null, accounts: Array<{ accountId: string, name: string, mask: string | null, type: string, subtype: string | null, ledgerAccount: string | null, importFrom: string | null }> }>, accounts: Array<{ name: string, closedOn: string | null, currencies: Array<string> }>, balanceSheet: { exact: boolean, assets: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, liabilities: Array<{ account: string, balances: Array<{ number: string, currency: string }> }> } };

export type BankingQueryVariables = Exact<{
  at: string;
}>;


export type BankingQuery = { connectedBanks: Array<{ itemId: string, institutionName: string | null, connectedOn: string | null, lastSyncedAt: string | null, lastErrorCode: string | null, lastNotice: string | null, accounts: Array<{ accountId: string, name: string, mask: string | null, type: string, subtype: string | null, ledgerAccount: string | null, importFrom: string | null }> }>, accounts: Array<{ name: string, closedOn: string | null, currencies: Array<string> }>, balanceSheet: { exact: boolean, assets: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, liabilities: Array<{ account: string, balances: Array<{ number: string, currency: string }> }> } };

export type CreatePlaidLinkTokenMutationVariables = Exact<{
  itemId?: string | null | undefined;
}>;


export type CreatePlaidLinkTokenMutation = { createPlaidLinkToken: { linkToken: string } };

export type ConnectBankMutationVariables = Exact<{
  publicToken: string;
}>;


export type ConnectBankMutation = { connectBank: { itemId: string, institutionName: string | null } };

export type MapBankAccountMutationVariables = Exact<{
  itemId: string;
  accountId: string;
  ledgerAccount: string;
  importFrom?: string | null | undefined;
}>;


export type MapBankAccountMutation = { mapBankAccount: { itemId: string } };

export type UnmapBankAccountMutationVariables = Exact<{
  itemId: string;
  accountId: string;
}>;


export type UnmapBankAccountMutation = { unmapBankAccount: { itemId: string } };

export type RefreshBankAccountsMutationVariables = Exact<{
  itemId: string;
}>;


export type RefreshBankAccountsMutation = { refreshBankAccounts: { itemId: string } };

export type DisconnectBankMutationVariables = Exact<{
  itemId: string;
}>;


export type DisconnectBankMutation = { disconnectBank: boolean };

export type ClassifyBankTransactionsMutationVariables = Exact<{
  items: Array<ClassifyInput> | ClassifyInput;
}>;


export type ClassifyBankTransactionsMutation = { classifyBankTransactions: Array<{ transactionId: string, ok: boolean, code: string | null, message: string | null }> };

export type IgnoreBankTransactionsMutationVariables = Exact<{
  items: Array<IgnoreInput> | IgnoreInput;
}>;


export type IgnoreBankTransactionsMutation = { ignoreBankTransactions: Array<{ transactionId: string, ok: boolean, code: string | null, message: string | null }> };

export type FetchBankTransactionsMutationVariables = Exact<{
  itemId: string;
}>;


export type FetchBankTransactionsMutation = { fetchBankTransactions: { added: number, stoppedBy: string | null } };

export type ChartOfAccountsQueryVariables = Exact<{
  at: string;
}>;


export type ChartOfAccountsQuery = { accounts: Array<{ name: string, openedOn: string, closedOn: string | null, currencies: Array<string>, metadata: Array<{ key: string, value: string }> }>, balanceSheet: { exact: boolean, assets: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, liabilities: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, equity: Array<{ account: string, balances: Array<{ number: string, currency: string }> }> } };

export type SetCompanyLabelMutationVariables = Exact<{
  label: string;
}>;


export type SetCompanyLabelMutation = { setLabel: string };

export type SetFiscalYearStartMutationVariables = Exact<{
  start: string;
}>;


export type SetFiscalYearStartMutation = { setFiscalYearStart: string };

export type JournalEntryFragment = { txid: string, date: string, payee: string | null, narration: string | null, metadata: Array<{ key: string, value: string }>, postings: Array<{ account: string, amount: { number: string, currency: string } }> };

export type GrantAccessMutationVariables = Exact<{
  name: string;
  role: AccessRole;
}>;


export type GrantAccessMutation = { grantAccess: { userId: string, name: string, role: AccessRole, key: string } };

export type LedgerHealthQueryVariables = Exact<{ [key: string]: never; }>;


export type LedgerHealthQuery = { health: { status: string, version: string } };

export type JournalEntryAccountsQueryVariables = Exact<{ [key: string]: never; }>;


export type JournalEntryAccountsQuery = { accounts: Array<{ name: string, openedOn: string, closedOn: string | null, currencies: Array<string> }> };

export type AppendJournalEntryMutationVariables = Exact<{
  input: TransactionInput;
}>;


export type AppendJournalEntryMutation = { appendTransaction: { txid: string, alreadyExisted: boolean } };

export type MeQueryVariables = Exact<{ [key: string]: never; }>;


export type MeQuery = { me: { ledger: string, label: string | null, fiscalYearStart: string | null, role: CallerRole, userId: string | null, name: string | null, expires: string | null, allowedFields: Array<string> } };

export type NodeStatusQueryVariables = Exact<{ [key: string]: never; }>;


export type NodeStatusQuery = { health: { status: string, heads: number, peers: number, version: string }, peers: Array<{ id: string }> };

export type VerifyBooksQueryVariables = Exact<{ [key: string]: never; }>;


export type VerifyBooksQuery = { verify: { ok: boolean, nodesChecked: number, errors: Array<string>, truncated: number, quarantined: Array<string>, quarantinedTotal: number, unparsableBlocks: number, balanceAssertions: { evaluated: number, passed: number, failed: number, ok: boolean, failures: Array<{ account: string, date: string, expected: string, actual: string, actualExact: boolean, currency: string }> } } };

export type AccessListQueryVariables = Exact<{ [key: string]: never; }>;


export type AccessListQuery = { accessList: Array<{ userId: string, name: string, role: AccessRole, expires: string | null, expired: boolean }> };

export type GrantPersonAccessMutationVariables = Exact<{
  name?: string | null | undefined;
  role: AccessRole;
  expires?: string | null | undefined;
  userId?: string | null | undefined;
}>;


export type GrantPersonAccessMutation = { grantAccess: { userId: string, name: string, key: string } };

export type RenamePersonMutationVariables = Exact<{
  userId: string;
  name: string;
}>;


export type RenamePersonMutation = { renameUser: boolean };

export type RevokePersonAccessMutationVariables = Exact<{
  userId: string;
}>;


export type RevokePersonAccessMutation = { revokeAccess: boolean };

export type IncomeStatementFiguresFragment = { from: string, to: string, exact: boolean, income: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, expenses: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, net: Array<{ number: string, currency: string }> };

export type RegisterQueryVariables = Exact<{
  account: string;
  from?: string | null | undefined;
  to?: string | null | undefined;
  limit: number;
  offset: number;
}>;


export type RegisterQuery = { register: Array<{ id: string, txid: string, date: string, flag: string, payee: string | null, narration: string | null, exact: boolean, otherAccounts: Array<string>, amount: { number: string, currency: string }, balance: Array<{ number: string, currency: string }>, entryMetadata: Array<{ key: string, value: string }> }>, latest: Array<{ exact: boolean, balance: Array<{ number: string, currency: string }> }>, accounts: Array<{ name: string, closedOn: string | null, metadata: Array<{ key: string, value: string }> }> };

export type RegisterAccountsQueryVariables = Exact<{ [key: string]: never; }>;


export type RegisterAccountsQuery = { accounts: Array<{ name: string, closedOn: string | null, metadata: Array<{ key: string, value: string }> }> };

export type TransactionEntryFragment = { txid: string, date: string, flag: string, payee: string | null, narration: string | null, tags: Array<string>, links: Array<string>, enteredBy: string | null, metadata: Array<{ key: string, value: string }>, postings: Array<{ account: string, amount: { number: string, currency: string }, cost: { number: string, currency: string } | null, price: { number: string, currency: string } | null }> };

export type TransactionQueryVariables = Exact<{
  txid: string;
}>;


export type TransactionQuery = { transaction: { txid: string, date: string, flag: string, payee: string | null, narration: string | null, tags: Array<string>, links: Array<string>, enteredBy: string | null, metadata: Array<{ key: string, value: string }>, postings: Array<{ account: string, amount: { number: string, currency: string }, cost: { number: string, currency: string } | null, price: { number: string, currency: string } | null }> } | null };

export type TrialBalanceQueryVariables = Exact<{
  at: string;
}>;


export type TrialBalanceQuery = { trialBalance: { at: string, exact: boolean, totalDebits: Array<{ number: string, currency: string }>, totalCredits: Array<{ number: string, currency: string }>, rows: Array<{ account: string, debits: Array<{ number: string, currency: string }>, credits: Array<{ number: string, currency: string }> }> } };

export class TypedDocumentString<TResult, TVariables>
  extends String
  implements DocumentTypeDecoration<TResult, TVariables>
{
  __apiType?: NonNullable<DocumentTypeDecoration<TResult, TVariables>['__apiType']>;
  private value: string;
  public __meta__?: Record<string, any> | undefined;

  constructor(value: string, __meta__?: Record<string, any> | undefined) {
    super(value);
    this.value = value;
    this.__meta__ = __meta__;
  }

  override toString(): string & DocumentTypeDecoration<TResult, TVariables> {
    return this.value;
  }
}
export const BalanceSheetFiguresFragmentDoc = new TypedDocumentString(`
    fragment BalanceSheetFigures on BalanceSheet {
  at
  exact
  assets {
    account
    balances {
      number
      currency
    }
  }
  liabilities {
    account
    balances {
      number
      currency
    }
  }
  equity {
    account
    balances {
      number
      currency
    }
  }
}
    `, {"fragmentName":"BalanceSheetFigures"}) as unknown as TypedDocumentString<BalanceSheetFiguresFragment, unknown>;
export const BankingFiguresFragmentDoc = new TypedDocumentString(`
    fragment BankingFigures on QueryRoot {
  connectedBanks {
    itemId
    institutionName
    connectedOn
    lastSyncedAt
    lastErrorCode
    lastNotice
    accounts {
      accountId
      name
      mask
      type
      subtype
      ledgerAccount
      importFrom
    }
  }
  accounts {
    name
    closedOn
    currencies
  }
  balanceSheet(at: $at) {
    exact
    assets {
      account
      balances {
        number
        currency
      }
    }
    liabilities {
      account
      balances {
        number
        currency
      }
    }
  }
}
    `, {"fragmentName":"BankingFigures"}) as unknown as TypedDocumentString<BankingFiguresFragment, unknown>;
export const InboxEntryFiguresFragmentDoc = new TypedDocumentString(`
    fragment InboxEntryFigures on InboxEntry {
  transactionId
  itemId
  accountId
  accountName
  accountMask
  ledgerAccount
  date
  amount {
    number
    currency
  }
  payee
  description
  category
}
    `, {"fragmentName":"InboxEntryFigures"}) as unknown as TypedDocumentString<InboxEntryFiguresFragment, unknown>;
export const InboxPageFiguresFragmentDoc = new TypedDocumentString(`
    fragment InboxPageFigures on BankInboxPage {
  total
  transactions {
    ...InboxEntryFigures
  }
}
    fragment InboxEntryFigures on InboxEntry {
  transactionId
  itemId
  accountId
  accountName
  accountMask
  ledgerAccount
  date
  amount {
    number
    currency
  }
  payee
  description
  category
}`, {"fragmentName":"InboxPageFigures"}) as unknown as TypedDocumentString<InboxPageFiguresFragment, unknown>;
export const JournalEntryFragmentDoc = new TypedDocumentString(`
    fragment JournalEntry on Transaction {
  txid
  date
  payee
  narration
  metadata {
    key
    value
  }
  postings {
    account
    amount {
      number
      currency
    }
  }
}
    `, {"fragmentName":"JournalEntry"}) as unknown as TypedDocumentString<JournalEntryFragment, unknown>;
export const IncomeStatementFiguresFragmentDoc = new TypedDocumentString(`
    fragment IncomeStatementFigures on IncomeStatement {
  from
  to
  exact
  income {
    account
    balances {
      number
      currency
    }
  }
  expenses {
    account
    balances {
      number
      currency
    }
  }
  net {
    number
    currency
  }
}
    `, {"fragmentName":"IncomeStatementFigures"}) as unknown as TypedDocumentString<IncomeStatementFiguresFragment, unknown>;
export const TransactionEntryFragmentDoc = new TypedDocumentString(`
    fragment TransactionEntry on Transaction {
  txid
  date
  flag
  payee
  narration
  tags
  links
  enteredBy
  metadata {
    key
    value
  }
  postings {
    account
    amount {
      number
      currency
    }
    cost {
      number
      currency
    }
    price {
      number
      currency
    }
  }
}
    `, {"fragmentName":"TransactionEntry"}) as unknown as TypedDocumentString<TransactionEntryFragment, unknown>;
export const OpenAccountDocument = new TypedDocumentString(`
    mutation OpenAccount($name: String!, $date: Date!, $currencies: [String!], $metadata: [MetadataInput!]) {
  openAccount(
    name: $name
    date: $date
    currencies: $currencies
    metadata: $metadata
  )
}
    `) as unknown as TypedDocumentString<OpenAccountMutation, OpenAccountMutationVariables>;
export const UpdateAccountDocument = new TypedDocumentString(`
    mutation UpdateAccount($name: String!, $metadata: [MetadataInput!]!) {
  updateAccount(name: $name, metadata: $metadata)
}
    `) as unknown as TypedDocumentString<UpdateAccountMutation, UpdateAccountMutationVariables>;
export const CloseAccountDocument = new TypedDocumentString(`
    mutation CloseAccount($name: String!, $date: Date!) {
  closeAccount(name: $name, date: $date)
}
    `) as unknown as TypedDocumentString<CloseAccountMutation, CloseAccountMutationVariables>;
export const ConnectSandboxBankDocument = new TypedDocumentString(`
    mutation ConnectSandboxBank {
  connectSandboxBank {
    itemId
    institutionName
  }
}
    `) as unknown as TypedDocumentString<ConnectSandboxBankMutation, ConnectSandboxBankMutationVariables>;
export const FireSandboxWebhookDocument = new TypedDocumentString(`
    mutation FireSandboxWebhook($itemId: String!) {
  fireSandboxWebhook(itemId: $itemId)
}
    `) as unknown as TypedDocumentString<FireSandboxWebhookMutation, FireSandboxWebhookMutationVariables>;
export const ResetSandboxLoginDocument = new TypedDocumentString(`
    mutation ResetSandboxLogin($itemId: String!) {
  resetSandboxLogin(itemId: $itemId)
}
    `) as unknown as TypedDocumentString<ResetSandboxLoginMutation, ResetSandboxLoginMutationVariables>;
export const UpdateBankWebhooksDocument = new TypedDocumentString(`
    mutation UpdateBankWebhooks {
  updateBankWebhooks
}
    `) as unknown as TypedDocumentString<UpdateBankWebhooksMutation, UpdateBankWebhooksMutationVariables>;
export const BankingWithInboxDocument = new TypedDocumentString(`
    query BankingWithInbox($at: Date!) {
  ...BankingFigures
  bankInbox(first: 1000) {
    ...InboxPageFigures
  }
}
    fragment BankingFigures on QueryRoot {
  connectedBanks {
    itemId
    institutionName
    connectedOn
    lastSyncedAt
    lastErrorCode
    lastNotice
    accounts {
      accountId
      name
      mask
      type
      subtype
      ledgerAccount
      importFrom
    }
  }
  accounts {
    name
    closedOn
    currencies
  }
  balanceSheet(at: $at) {
    exact
    assets {
      account
      balances {
        number
        currency
      }
    }
    liabilities {
      account
      balances {
        number
        currency
      }
    }
  }
}
fragment InboxEntryFigures on InboxEntry {
  transactionId
  itemId
  accountId
  accountName
  accountMask
  ledgerAccount
  date
  amount {
    number
    currency
  }
  payee
  description
  category
}
fragment InboxPageFigures on BankInboxPage {
  total
  transactions {
    ...InboxEntryFigures
  }
}`) as unknown as TypedDocumentString<BankingWithInboxQuery, BankingWithInboxQueryVariables>;
export const BankingDocument = new TypedDocumentString(`
    query Banking($at: Date!) {
  ...BankingFigures
}
    fragment BankingFigures on QueryRoot {
  connectedBanks {
    itemId
    institutionName
    connectedOn
    lastSyncedAt
    lastErrorCode
    lastNotice
    accounts {
      accountId
      name
      mask
      type
      subtype
      ledgerAccount
      importFrom
    }
  }
  accounts {
    name
    closedOn
    currencies
  }
  balanceSheet(at: $at) {
    exact
    assets {
      account
      balances {
        number
        currency
      }
    }
    liabilities {
      account
      balances {
        number
        currency
      }
    }
  }
}`) as unknown as TypedDocumentString<BankingQuery, BankingQueryVariables>;
export const CreatePlaidLinkTokenDocument = new TypedDocumentString(`
    mutation CreatePlaidLinkToken($itemId: String) {
  createPlaidLinkToken(itemId: $itemId) {
    linkToken
  }
}
    `) as unknown as TypedDocumentString<CreatePlaidLinkTokenMutation, CreatePlaidLinkTokenMutationVariables>;
export const ConnectBankDocument = new TypedDocumentString(`
    mutation ConnectBank($publicToken: String!) {
  connectBank(publicToken: $publicToken) {
    itemId
    institutionName
  }
}
    `) as unknown as TypedDocumentString<ConnectBankMutation, ConnectBankMutationVariables>;
export const MapBankAccountDocument = new TypedDocumentString(`
    mutation MapBankAccount($itemId: String!, $accountId: String!, $ledgerAccount: String!, $importFrom: Date) {
  mapBankAccount(
    itemId: $itemId
    accountId: $accountId
    ledgerAccount: $ledgerAccount
    importFrom: $importFrom
  ) {
    itemId
  }
}
    `) as unknown as TypedDocumentString<MapBankAccountMutation, MapBankAccountMutationVariables>;
export const UnmapBankAccountDocument = new TypedDocumentString(`
    mutation UnmapBankAccount($itemId: String!, $accountId: String!) {
  unmapBankAccount(itemId: $itemId, accountId: $accountId) {
    itemId
  }
}
    `) as unknown as TypedDocumentString<UnmapBankAccountMutation, UnmapBankAccountMutationVariables>;
export const RefreshBankAccountsDocument = new TypedDocumentString(`
    mutation RefreshBankAccounts($itemId: String!) {
  refreshBankAccounts(itemId: $itemId) {
    itemId
  }
}
    `) as unknown as TypedDocumentString<RefreshBankAccountsMutation, RefreshBankAccountsMutationVariables>;
export const DisconnectBankDocument = new TypedDocumentString(`
    mutation DisconnectBank($itemId: String!) {
  disconnectBank(itemId: $itemId)
}
    `) as unknown as TypedDocumentString<DisconnectBankMutation, DisconnectBankMutationVariables>;
export const ClassifyBankTransactionsDocument = new TypedDocumentString(`
    mutation ClassifyBankTransactions($items: [ClassifyInput!]!) {
  classifyBankTransactions(items: $items) {
    transactionId
    ok
    code
    message
  }
}
    `) as unknown as TypedDocumentString<ClassifyBankTransactionsMutation, ClassifyBankTransactionsMutationVariables>;
export const IgnoreBankTransactionsDocument = new TypedDocumentString(`
    mutation IgnoreBankTransactions($items: [IgnoreInput!]!) {
  ignoreBankTransactions(items: $items) {
    transactionId
    ok
    code
    message
  }
}
    `) as unknown as TypedDocumentString<IgnoreBankTransactionsMutation, IgnoreBankTransactionsMutationVariables>;
export const FetchBankTransactionsDocument = new TypedDocumentString(`
    mutation FetchBankTransactions($itemId: String!) {
  fetchBankTransactions(itemId: $itemId) {
    added
    stoppedBy
  }
}
    `) as unknown as TypedDocumentString<FetchBankTransactionsMutation, FetchBankTransactionsMutationVariables>;
export const ChartOfAccountsDocument = new TypedDocumentString(`
    query ChartOfAccounts($at: Date!) {
  accounts {
    name
    openedOn
    closedOn
    currencies
    metadata {
      key
      value
    }
  }
  balanceSheet(at: $at) {
    exact
    assets {
      account
      balances {
        number
        currency
      }
    }
    liabilities {
      account
      balances {
        number
        currency
      }
    }
    equity {
      account
      balances {
        number
        currency
      }
    }
  }
}
    `) as unknown as TypedDocumentString<ChartOfAccountsQuery, ChartOfAccountsQueryVariables>;
export const SetCompanyLabelDocument = new TypedDocumentString(`
    mutation SetCompanyLabel($label: String!) {
  setLabel(label: $label)
}
    `) as unknown as TypedDocumentString<SetCompanyLabelMutation, SetCompanyLabelMutationVariables>;
export const SetFiscalYearStartDocument = new TypedDocumentString(`
    mutation SetFiscalYearStart($start: String!) {
  setFiscalYearStart(start: $start)
}
    `) as unknown as TypedDocumentString<SetFiscalYearStartMutation, SetFiscalYearStartMutationVariables>;
export const GrantAccessDocument = new TypedDocumentString(`
    mutation GrantAccess($name: String!, $role: AccessRole!) {
  grantAccess(name: $name, role: $role) {
    userId
    name
    role
    key
  }
}
    `) as unknown as TypedDocumentString<GrantAccessMutation, GrantAccessMutationVariables>;
export const LedgerHealthDocument = new TypedDocumentString(`
    query LedgerHealth {
  health {
    status
    version
  }
}
    `) as unknown as TypedDocumentString<LedgerHealthQuery, LedgerHealthQueryVariables>;
export const JournalEntryAccountsDocument = new TypedDocumentString(`
    query JournalEntryAccounts {
  accounts {
    name
    openedOn
    closedOn
    currencies
  }
}
    `) as unknown as TypedDocumentString<JournalEntryAccountsQuery, JournalEntryAccountsQueryVariables>;
export const AppendJournalEntryDocument = new TypedDocumentString(`
    mutation AppendJournalEntry($input: TransactionInput!) {
  appendTransaction(input: $input) {
    txid
    alreadyExisted
  }
}
    `) as unknown as TypedDocumentString<AppendJournalEntryMutation, AppendJournalEntryMutationVariables>;
export const MeDocument = new TypedDocumentString(`
    query Me {
  me {
    ledger
    label
    fiscalYearStart
    role
    userId
    name
    expires
    allowedFields
  }
}
    `) as unknown as TypedDocumentString<MeQuery, MeQueryVariables>;
export const NodeStatusDocument = new TypedDocumentString(`
    query NodeStatus {
  health {
    status
    heads
    peers
    version
  }
  peers {
    id
  }
}
    `) as unknown as TypedDocumentString<NodeStatusQuery, NodeStatusQueryVariables>;
export const VerifyBooksDocument = new TypedDocumentString(`
    query VerifyBooks {
  verify {
    ok
    nodesChecked
    errors
    truncated
    balanceAssertions {
      evaluated
      passed
      failed
      ok
      failures {
        account
        date
        expected
        actual
        actualExact
        currency
      }
    }
    quarantined
    quarantinedTotal
    unparsableBlocks
  }
}
    `) as unknown as TypedDocumentString<VerifyBooksQuery, VerifyBooksQueryVariables>;
export const AccessListDocument = new TypedDocumentString(`
    query AccessList {
  accessList {
    userId
    name
    role
    expires
    expired
  }
}
    `) as unknown as TypedDocumentString<AccessListQuery, AccessListQueryVariables>;
export const GrantPersonAccessDocument = new TypedDocumentString(`
    mutation GrantPersonAccess($name: String, $role: AccessRole!, $expires: Date, $userId: String) {
  grantAccess(name: $name, role: $role, expires: $expires, userId: $userId) {
    userId
    name
    key
  }
}
    `) as unknown as TypedDocumentString<GrantPersonAccessMutation, GrantPersonAccessMutationVariables>;
export const RenamePersonDocument = new TypedDocumentString(`
    mutation RenamePerson($userId: String!, $name: String!) {
  renameUser(userId: $userId, name: $name)
}
    `) as unknown as TypedDocumentString<RenamePersonMutation, RenamePersonMutationVariables>;
export const RevokePersonAccessDocument = new TypedDocumentString(`
    mutation RevokePersonAccess($userId: String!) {
  revokeAccess(userId: $userId)
}
    `) as unknown as TypedDocumentString<RevokePersonAccessMutation, RevokePersonAccessMutationVariables>;
export const RegisterDocument = new TypedDocumentString(`
    query Register($account: String!, $from: Date, $to: Date, $limit: Int!, $offset: Int!) {
  register(
    account: $account
    from: $from
    to: $to
    limit: $limit
    offset: $offset
  ) {
    id
    txid
    date
    flag
    payee
    narration
    amount {
      number
      currency
    }
    balance {
      number
      currency
    }
    exact
    otherAccounts
    entryMetadata {
      key
      value
    }
  }
  latest: register(account: $account, limit: 1) {
    balance {
      number
      currency
    }
    exact
  }
  accounts {
    name
    closedOn
    metadata {
      key
      value
    }
  }
}
    `) as unknown as TypedDocumentString<RegisterQuery, RegisterQueryVariables>;
export const RegisterAccountsDocument = new TypedDocumentString(`
    query RegisterAccounts {
  accounts {
    name
    closedOn
    metadata {
      key
      value
    }
  }
}
    `) as unknown as TypedDocumentString<RegisterAccountsQuery, RegisterAccountsQueryVariables>;
export const TransactionDocument = new TypedDocumentString(`
    query Transaction($txid: TxId!) {
  transaction(txid: $txid) {
    ...TransactionEntry
  }
}
    fragment TransactionEntry on Transaction {
  txid
  date
  flag
  payee
  narration
  tags
  links
  enteredBy
  metadata {
    key
    value
  }
  postings {
    account
    amount {
      number
      currency
    }
    cost {
      number
      currency
    }
    price {
      number
      currency
    }
  }
}`) as unknown as TypedDocumentString<TransactionQuery, TransactionQueryVariables>;
export const TrialBalanceDocument = new TypedDocumentString(`
    query TrialBalance($at: Date!) {
  trialBalance(at: $at) {
    at
    exact
    totalDebits {
      number
      currency
    }
    totalCredits {
      number
      currency
    }
    rows {
      account
      debits {
        number
        currency
      }
      credits {
        number
        currency
      }
    }
  }
}
    `) as unknown as TypedDocumentString<TrialBalanceQuery, TrialBalanceQueryVariables>;