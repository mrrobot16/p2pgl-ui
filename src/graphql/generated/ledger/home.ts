import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** A report period, both days included (011 unit 12). */
export type PeriodInput = {
  from: string;
  to: string;
};

export type HomeFiguresFragment = { incomeStatements?: Array<{ exact: boolean, income: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, expenses: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, net: Array<{ number: string, currency: string }> }>, accounts: Array<{ name: string, openedOn: string, closedOn: string | null, currencies: Array<string>, metadata: Array<{ key: string, value: string }> }>, balanceSheet?: { exact: boolean, assets: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, liabilities: Array<{ account: string, balances: Array<{ number: string, currency: string }> }> }, connectedBanks?: Array<{ itemId: string, institutionName: string | null, connectedOn: string | null, lastSyncedAt: string | null, lastErrorCode: string | null, lastNotice: string | null, accounts: Array<{ accountId: string, name: string, mask: string | null, type: string, subtype: string | null, ledgerAccount: string | null, importFrom: string | null, balanceReadAt: string | null, currentBalance: { number: string, currency: string } | null }> }> };

export type HomeQueryVariables = Exact<{
  periods: Array<PeriodInput> | PeriodInput;
  at: string;
  withFigures: boolean;
  withBalances: boolean;
  withBanks: boolean;
}>;


export type HomeQuery = { incomeStatements?: Array<{ exact: boolean, income: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, expenses: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, net: Array<{ number: string, currency: string }> }>, accounts: Array<{ name: string, openedOn: string, closedOn: string | null, currencies: Array<string>, metadata: Array<{ key: string, value: string }> }>, balanceSheet?: { exact: boolean, assets: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, liabilities: Array<{ account: string, balances: Array<{ number: string, currency: string }> }> }, connectedBanks?: Array<{ itemId: string, institutionName: string | null, connectedOn: string | null, lastSyncedAt: string | null, lastErrorCode: string | null, lastNotice: string | null, accounts: Array<{ accountId: string, name: string, mask: string | null, type: string, subtype: string | null, ledgerAccount: string | null, importFrom: string | null, balanceReadAt: string | null, currentBalance: { number: string, currency: string } | null }> }> };

export type HomeWithWaitingQueryVariables = Exact<{
  periods: Array<PeriodInput> | PeriodInput;
  at: string;
  withFigures: boolean;
  withBalances: boolean;
  withBanks: boolean;
}>;


export type HomeWithWaitingQuery = { bankInbox: { waitingByAccount: Array<{ itemId: string, accountId: string, waiting: number }> }, incomeStatements?: Array<{ exact: boolean, income: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, expenses: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, net: Array<{ number: string, currency: string }> }>, accounts: Array<{ name: string, openedOn: string, closedOn: string | null, currencies: Array<string>, metadata: Array<{ key: string, value: string }> }>, balanceSheet?: { exact: boolean, assets: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, liabilities: Array<{ account: string, balances: Array<{ number: string, currency: string }> }> }, connectedBanks?: Array<{ itemId: string, institutionName: string | null, connectedOn: string | null, lastSyncedAt: string | null, lastErrorCode: string | null, lastNotice: string | null, accounts: Array<{ accountId: string, name: string, mask: string | null, type: string, subtype: string | null, ledgerAccount: string | null, importFrom: string | null, balanceReadAt: string | null, currentBalance: { number: string, currency: string } | null }> }> };

export type HomeCashQueryVariables = Exact<{
  periods: Array<PeriodInput> | PeriodInput;
}>;


export type HomeCashQuery = { cashFlowStatements: Array<{ exact: boolean, cashAtEnd: Array<{ number: string, currency: string }> }> };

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
export const HomeFiguresFragmentDoc = new TypedDocumentString(`
    fragment HomeFigures on QueryRoot {
  incomeStatements(periods: $periods) @include(if: $withFigures) {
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
  balanceSheet(at: $at) @include(if: $withBalances) {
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
  connectedBanks @include(if: $withBanks) {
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
      currentBalance {
        number
        currency
      }
      balanceReadAt
    }
  }
}
    `, {"fragmentName":"HomeFigures"}) as unknown as TypedDocumentString<HomeFiguresFragment, unknown>;
export const HomeDocument = new TypedDocumentString(`
    query Home($periods: [PeriodInput!]!, $at: Date!, $withFigures: Boolean!, $withBalances: Boolean!, $withBanks: Boolean!) {
  ...HomeFigures
}
    fragment HomeFigures on QueryRoot {
  incomeStatements(periods: $periods) @include(if: $withFigures) {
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
  balanceSheet(at: $at) @include(if: $withBalances) {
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
  connectedBanks @include(if: $withBanks) {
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
      currentBalance {
        number
        currency
      }
      balanceReadAt
    }
  }
}`) as unknown as TypedDocumentString<HomeQuery, HomeQueryVariables>;
export const HomeWithWaitingDocument = new TypedDocumentString(`
    query HomeWithWaiting($periods: [PeriodInput!]!, $at: Date!, $withFigures: Boolean!, $withBalances: Boolean!, $withBanks: Boolean!) {
  ...HomeFigures
  bankInbox(first: 1) {
    waitingByAccount {
      itemId
      accountId
      waiting
    }
  }
}
    fragment HomeFigures on QueryRoot {
  incomeStatements(periods: $periods) @include(if: $withFigures) {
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
  balanceSheet(at: $at) @include(if: $withBalances) {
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
  connectedBanks @include(if: $withBanks) {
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
      currentBalance {
        number
        currency
      }
      balanceReadAt
    }
  }
}`) as unknown as TypedDocumentString<HomeWithWaitingQuery, HomeWithWaitingQueryVariables>;
export const HomeCashDocument = new TypedDocumentString(`
    query HomeCash($periods: [PeriodInput!]!) {
  cashFlowStatements(periods: $periods) {
    exact
    cashAtEnd {
      number
      currency
    }
  }
}
    `) as unknown as TypedDocumentString<HomeCashQuery, HomeCashQueryVariables>;