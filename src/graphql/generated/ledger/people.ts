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