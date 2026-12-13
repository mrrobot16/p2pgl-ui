import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type TrialBalanceQueryVariables = Exact<{
  at: string;
}>;


export type TrialBalanceQuery = { accounts: Array<{ name: string, metadata: Array<{ key: string, value: string }> }>, trialBalance: { at: string, exact: boolean, totalDebits: Array<{ number: string, currency: string }>, totalCredits: Array<{ number: string, currency: string }>, rows: Array<{ account: string, debits: Array<{ number: string, currency: string }>, credits: Array<{ number: string, currency: string }> }> } };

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

export const TrialBalanceDocument = new TypedDocumentString(`
    query TrialBalance($at: Date!) {
  accounts {
    name
    metadata {
      key
      value
    }
  }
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