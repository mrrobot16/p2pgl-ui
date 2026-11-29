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

export type BalanceSheetFiguresFragment = { at: string, exact: boolean, assets: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, liabilities: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, equity: Array<{ account: string, balances: Array<{ number: string, currency: string }> }> };

export type ChartOfAccountsQueryVariables = Exact<{
  at: string;
}>;


export type ChartOfAccountsQuery = { accounts: Array<{ name: string, openedOn: string, closedOn: string | null, currencies: Array<string> }>, balanceSheet: { exact: boolean, assets: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, liabilities: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, equity: Array<{ account: string, balances: Array<{ number: string, currency: string }> }> } };

export type JournalEntryFragment = { txid: string, date: string, payee: string | null, narration: string | null, postings: Array<{ account: string, amount: { number: string, currency: string } }> };

export type GrantAccessMutationVariables = Exact<{
  name: string;
  role: AccessRole;
}>;


export type GrantAccessMutation = { grantAccess: { userId: string, name: string, role: AccessRole, key: string } };

export type LedgerHealthQueryVariables = Exact<{ [key: string]: never; }>;


export type LedgerHealthQuery = { health: { status: string, version: string } };

export type IncomeStatementFiguresFragment = { from: string, to: string, exact: boolean, income: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, expenses: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, net: Array<{ number: string, currency: string }> };

export type TransactionEntryFragment = { txid: string, date: string, flag: string, payee: string | null, narration: string | null, tags: Array<string>, links: Array<string>, enteredBy: string | null, postings: Array<{ account: string, amount: { number: string, currency: string }, cost: { number: string, currency: string } | null, price: { number: string, currency: string } | null }> };

export type TransactionQueryVariables = Exact<{
  txid: string;
}>;


export type TransactionQuery = { transaction: { txid: string, date: string, flag: string, payee: string | null, narration: string | null, tags: Array<string>, links: Array<string>, enteredBy: string | null, postings: Array<{ account: string, amount: { number: string, currency: string }, cost: { number: string, currency: string } | null, price: { number: string, currency: string } | null }> } | null };

export type TrialBalanceQueryVariables = Exact<{
  at: string;
}>;


export type TrialBalanceQuery = { trialBalance: { at: string, totalDebit: string, totalCredit: string, exact: boolean, rows: Array<{ account: string, debit: string, credit: string }> } };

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
export const JournalEntryFragmentDoc = new TypedDocumentString(`
    fragment JournalEntry on Transaction {
  txid
  date
  payee
  narration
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
export const ChartOfAccountsDocument = new TypedDocumentString(`
    query ChartOfAccounts($at: Date!) {
  accounts {
    name
    openedOn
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
    totalDebit
    totalCredit
    exact
    rows {
      account
      debit
      credit
    }
  }
}
    `) as unknown as TypedDocumentString<TrialBalanceQuery, TrialBalanceQueryVariables>;