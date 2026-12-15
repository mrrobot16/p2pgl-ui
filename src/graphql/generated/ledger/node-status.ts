import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type NodeStatusQueryVariables = Exact<{ [key: string]: never; }>;


export type NodeStatusQuery = { health: { status: string, heads: number, version: string }, meshPeers: Array<{ id: string, name: string | null, webAddress: string | null, addresses: Array<string>, connected: boolean, lastHeardFrom: string | null }> };

export type VerifyBooksQueryVariables = Exact<{ [key: string]: never; }>;


export type VerifyBooksQuery = { accounts: Array<{ name: string, metadata: Array<{ key: string, value: string }> }>, verify: { ok: boolean, nodesChecked: number, errors: Array<string>, truncated: number, quarantined: Array<string>, quarantinedTotal: number, unparsableBlocks: number, balanceAssertions: { evaluated: number, passed: number, failed: number, ok: boolean, failures: Array<{ account: string, date: string, expected: string, actual: string, actualExact: boolean, currency: string }> } } };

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

export const NodeStatusDocument = new TypedDocumentString(`
    query NodeStatus {
  health {
    status
    heads
    version
  }
  meshPeers {
    id
    name
    webAddress
    addresses
    connected
    lastHeardFrom
  }
}
    `) as unknown as TypedDocumentString<NodeStatusQuery, NodeStatusQueryVariables>;
export const VerifyBooksDocument = new TypedDocumentString(`
    query VerifyBooks {
  accounts {
    name
    metadata {
      key
      value
    }
  }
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