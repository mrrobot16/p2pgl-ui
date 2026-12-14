import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** What the bank did to a booked transaction (014 unit 4b). */
export type BankChangeKind =
  /** Sent again with another date or amount. */
  | 'CHANGED'
  /** Withdrawn: the bank no longer has it. */
  | 'REMOVED';

export type RegisterQueryVariables = Exact<{
  account: string;
  from?: string | null | undefined;
  to?: string | null | undefined;
  limit: number;
  offset: number;
}>;


export type RegisterQuery = { registerPage: { total: number, rows: Array<{ id: string, txid: string, date: string, flag: string, payee: string | null, narration: string | null, exact: boolean, otherAccounts: Array<string>, amount: { number: string, currency: string }, balance: Array<{ number: string, currency: string }>, bankChange: { kind: BankChangeKind, date: string | null, amount: { number: string, currency: string } | null } | null, entryMetadata: Array<{ key: string, value: string }> }> }, latest: Array<{ exact: boolean, balance: Array<{ number: string, currency: string }> }>, accounts: Array<{ name: string, closedOn: string | null, metadata: Array<{ key: string, value: string }> }> };

export type RegisterAccountsQueryVariables = Exact<{ [key: string]: never; }>;


export type RegisterAccountsQuery = { accounts: Array<{ name: string, closedOn: string | null, metadata: Array<{ key: string, value: string }> }> };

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

export const RegisterDocument = new TypedDocumentString(`
    query Register($account: String!, $from: Date, $to: Date, $limit: Int!, $offset: Int!) {
  registerPage(
    account: $account
    from: $from
    to: $to
    limit: $limit
    offset: $offset
  ) {
    total
    rows {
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
      bankChange {
        kind
        date
        amount {
          number
          currency
        }
      }
      entryMetadata {
        key
        value
      }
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