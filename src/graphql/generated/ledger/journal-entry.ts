import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** Input for a monetary amount. */
export type AmountInput = {
  currency: string;
  number: string;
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

export type JournalEntryAccountsQueryVariables = Exact<{ [key: string]: never; }>;


export type JournalEntryAccountsQuery = { accounts: Array<{ name: string, openedOn: string, closedOn: string | null, currencies: Array<string>, metadata: Array<{ key: string, value: string }> }>, records: Array<{ description: string, metadata: Array<{ key: string, value: string }> }> };

export type AppendJournalEntryMutationVariables = Exact<{
  input: TransactionInput;
}>;


export type AppendJournalEntryMutation = { appendTransaction: { txid: string, alreadyExisted: boolean } };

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

export const JournalEntryAccountsDocument = new TypedDocumentString(`
    query JournalEntryAccounts {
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
  records(type: "ui-dimension-value", limit: 10000) {
    description
    metadata {
      key
      value
    }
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