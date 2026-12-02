import type { DocumentTypeDecoration } from "@graphql-typed-document-node/core";

import type { LedgerRequest } from "@/lib/gl-node/use-ledger-query";

/**
 * gl-node prices a report, or a journal page of up to a few thousand rows
 * (`JOURNAL_PAGE_SIZE`, src/lib/reports/drill-down.ts),
 * at 512 of a request's 4096 (its query cost, `HEAVY_RESOLVER_COMPLEXITY`
 * and `journal_complexity`), its fields on top: seven fit in a request,
 * eight don't (docs/api-gaps.md item 7). A field left out with
 * `@include(if: false)` still counts, so each request names only the
 * fields it wants.
 */
export const FIELDS_PER_REQUEST = 7;

/**
 * A generated fragment (any module's `TypedDocumentString`, each module
 * having its own class): its text, its name in `__meta__`, its result type.
 */
export type GeneratedFragment<Figures> = DocumentTypeDecoration<Figures, unknown> & { toString(): string; __meta__?: Record<string, unknown> };

/** A root field of gl-node asked for many times over, and the generated fragment the screen asks it for. */
export type AliasedField<Figures> = {
  /** The operation's name, for gl-node's logs (`ProfitAndLossColumns`). */
  operationName: string;
  field: "incomeStatement" | "balanceSheet" | "journal" | "bankInbox" | "ignoredBankTransactions";
  fragment: GeneratedFragment<Figures>;
  /** Its arguments and their GraphQL types (`from: Date!`). */
  arguments: readonly { name: string; type: string }[];
};

/** One asking of the field: a value for each of its arguments. */
export type FieldArguments = Record<string, string | number | boolean | null>;

const ALIAS_PREFIX = "field";

function fragmentName(fragment: GeneratedFragment<unknown>): string {
  const name = fragment.__meta__?.fragmentName;
  if (typeof name !== "string") throw new Error("A generated fragment carries its name.");
  return name;
}

/**
 * The requests that ask for `field` once per entry of `askings`, in order:
 * each under its own alias with its own variables (never written into the
 * text), at most {@link FIELDS_PER_REQUEST} to a request. Each is a whole
 * answer of its own (docs/plan.md, Report totals).
 */
export function aliasedRequests<Figures>(aliased: AliasedField<Figures>, askings: readonly FieldArguments[]): LedgerRequest[] {
  const name = fragmentName(aliased.fragment);
  const requests: LedgerRequest[] = [];
  for (let start = 0; start < askings.length; start += FIELDS_PER_REQUEST) {
    const batch = askings.slice(start, start + FIELDS_PER_REQUEST);
    const variables: Record<string, string | number | boolean | null> = {};
    const definitions: string[] = [];
    const fields = batch.map((asking, index) => {
      const passed = aliased.arguments.map((argument) => {
        const variable = `${argument.name}${index}`;
        variables[variable] = asking[argument.name] ?? null;
        definitions.push(`$${variable}: ${argument.type}`);
        return `${argument.name}: $${variable}`;
      });
      return `  ${ALIAS_PREFIX}${index}: ${aliased.field}(${passed.join(", ")}) { ...${name} }`;
    });
    const operation = `query ${aliased.operationName}(${definitions.join(", ")}) {\n${fields.join("\n")}\n}\n${aliased.fragment.toString()}`;
    requests.push({ operation, variables });
  }
  return requests;
}

/** The answers to {@link aliasedRequests}, one per asking, in order. */
export function aliasedAnswers<Figures>(answers: readonly unknown[]): Figures[] {
  return answers.flatMap((answer) => {
    const byAlias = answer as Record<string, Figures>;
    return Object.keys(byAlias)
      .sort((first, second) => Number(first.slice(ALIAS_PREFIX.length)) - Number(second.slice(ALIAS_PREFIX.length)))
      .map((alias) => byAlias[alias]);
  });
}
