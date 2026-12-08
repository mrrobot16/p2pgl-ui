import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/**
 * One transaction to book: the account it goes to (the other side of the
 * bank's), or its split into `lines` (011 unit 4b), exactly one of the two;
 * and the payee and narration when not Plaid's (an empty one leaves it
 * out).
 */
export type ClassifyInput = {
  account?: string | null | undefined;
  /**
   * The split (011 unit 4b): at most 100 lines, in the bank's sign,
   * adding up exactly to the bank amount.
   */
  lines?: Array<SplitLineInput> | null | undefined;
  narration?: string | null | undefined;
  payee?: string | null | undefined;
  transactionId: string;
};

/** A metadata entry to write: a `ui-` key and its text (011 unit 3). */
export type MetadataInput = {
  key: string;
  value: string;
};

/**
 * One line of a split bank transaction (011 unit 4b): its account, its
 * amount in the bank's sign (money out negative, as the inbox gives it),
 * and its own metadata under the rule a line's keys follow (`ui-` keys).
 */
export type SplitLineInput = {
  account: string;
  amount: string;
  metadata?: Array<MetadataInput>;
};

export type SplitBankTransactionMutationVariables = Exact<{
  items: Array<ClassifyInput> | ClassifyInput;
}>;


export type SplitBankTransactionMutation = { classifyBankTransactions: Array<{ transactionId: string, ok: boolean, code: string | null, message: string | null, notOpen: Array<{ account: string, openedOn: string | null }> }> };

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

export const SplitBankTransactionDocument = new TypedDocumentString(`
    mutation SplitBankTransaction($items: [ClassifyInput!]!) {
  classifyBankTransactions(items: $items) {
    transactionId
    ok
    code
    message
    notOpen {
      account
      openedOn
    }
  }
}
    `) as unknown as TypedDocumentString<SplitBankTransactionMutation, SplitBankTransactionMutationVariables>;