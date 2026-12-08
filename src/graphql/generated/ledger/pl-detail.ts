import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type PlDetailLinesFragment = { total: number, rows: Array<{ id: string, account: string, txid: string, date: string, flag: string, payee: string | null, narration: string | null, exact: boolean, otherAccounts: Array<string>, amount: { number: string, currency: string }, periodBalance: Array<{ number: string, currency: string }>, entryMetadata: Array<{ key: string, value: string }> }> };

export type PlDetailStatementFragment = { from: string, to: string, exact: boolean, income: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, expenses: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, net: Array<{ number: string, currency: string }> };

export type PlDetailQueryVariables = Exact<{
  from: string;
  to: string;
  limit: number;
}>;


export type PlDetailQuery = { income: { total: number, rows: Array<{ id: string, account: string, txid: string, date: string, flag: string, payee: string | null, narration: string | null, exact: boolean, otherAccounts: Array<string>, amount: { number: string, currency: string }, periodBalance: Array<{ number: string, currency: string }>, entryMetadata: Array<{ key: string, value: string }> }> }, expenses: { total: number, rows: Array<{ id: string, account: string, txid: string, date: string, flag: string, payee: string | null, narration: string | null, exact: boolean, otherAccounts: Array<string>, amount: { number: string, currency: string }, periodBalance: Array<{ number: string, currency: string }>, entryMetadata: Array<{ key: string, value: string }> }> }, incomeStatement: { from: string, to: string, exact: boolean, income: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, expenses: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, net: Array<{ number: string, currency: string }> }, accounts: Array<{ name: string, metadata: Array<{ key: string, value: string }> }> };

export type PlDetailMoreQueryVariables = Exact<{
  account: string;
  from: string;
  to: string;
  limit: number;
  offset: number;
}>;


export type PlDetailMoreQuery = { registerPage: { total: number, rows: Array<{ id: string, account: string, txid: string, date: string, flag: string, payee: string | null, narration: string | null, exact: boolean, otherAccounts: Array<string>, amount: { number: string, currency: string }, periodBalance: Array<{ number: string, currency: string }>, entryMetadata: Array<{ key: string, value: string }> }> } };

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
export const PlDetailLinesFragmentDoc = new TypedDocumentString(`
    fragment PlDetailLines on RegisterPage {
  total
  rows {
    id
    account
    txid
    date
    flag
    payee
    narration
    amount {
      number
      currency
    }
    periodBalance {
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
}
    `, {"fragmentName":"PlDetailLines"}) as unknown as TypedDocumentString<PlDetailLinesFragment, unknown>;
export const PlDetailStatementFragmentDoc = new TypedDocumentString(`
    fragment PlDetailStatement on IncomeStatement {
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
    `, {"fragmentName":"PlDetailStatement"}) as unknown as TypedDocumentString<PlDetailStatementFragment, unknown>;
export const PlDetailDocument = new TypedDocumentString(`
    query PlDetail($from: Date!, $to: Date!, $limit: Int!) {
  income: registerPage(
    account: "Income"
    subaccounts: true
    oldestFirst: true
    from: $from
    to: $to
    limit: $limit
  ) {
    ...PlDetailLines
  }
  expenses: registerPage(
    account: "Expenses"
    subaccounts: true
    oldestFirst: true
    from: $from
    to: $to
    limit: $limit
  ) {
    ...PlDetailLines
  }
  incomeStatement(from: $from, to: $to) {
    ...PlDetailStatement
  }
  accounts {
    name
    metadata {
      key
      value
    }
  }
}
    fragment PlDetailLines on RegisterPage {
  total
  rows {
    id
    account
    txid
    date
    flag
    payee
    narration
    amount {
      number
      currency
    }
    periodBalance {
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
}
fragment PlDetailStatement on IncomeStatement {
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
}`) as unknown as TypedDocumentString<PlDetailQuery, PlDetailQueryVariables>;
export const PlDetailMoreDocument = new TypedDocumentString(`
    query PlDetailMore($account: String!, $from: Date!, $to: Date!, $limit: Int!, $offset: Int!) {
  registerPage(
    account: $account
    subaccounts: true
    oldestFirst: true
    from: $from
    to: $to
    limit: $limit
    offset: $offset
  ) {
    ...PlDetailLines
  }
}
    fragment PlDetailLines on RegisterPage {
  total
  rows {
    id
    account
    txid
    date
    flag
    payee
    narration
    amount {
      number
      currency
    }
    periodBalance {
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
}`) as unknown as TypedDocumentString<PlDetailMoreQuery, PlDetailMoreQueryVariables>;