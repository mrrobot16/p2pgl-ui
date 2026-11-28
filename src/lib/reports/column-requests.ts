import type { TypedDocumentString } from "@/graphql/generated/ledger";
import type { LedgerRequest } from "@/lib/gl-node/use-ledger-query";

/**
 * gl-node prices each report at 512 of a request's 4096 (its query cost,
 * `HEAVY_RESOLVER_COMPLEXITY`), its fields on top: seven reports fit in a
 * request, eight don't (docs/api-gaps.md item 7). A field left out with
 * `@include(if: false)` still counts, so each request names only the
 * reports it wants.
 */
export const REPORTS_PER_REQUEST = 7;

/** A report gl-node serves as one root field, and the generated fragment of figures the screen asks it for. */
export type ColumnReport<Figures> = {
  /** The operation's name, for gl-node's logs (`ProfitAndLossColumns`). */
  operationName: string;
  field: "incomeStatement" | "balanceSheet";
  fragment: TypedDocumentString<Figures, unknown>;
  /** Its arguments, all dates (`from`, `to`; or `at`). */
  argumentNames: readonly string[];
};

const ALIAS_PREFIX = "column";

function fragmentName(fragment: TypedDocumentString<unknown, unknown>): string {
  const name = (fragment.__meta__ as { fragmentName?: unknown } | undefined)?.fragmentName;
  if (typeof name !== "string") throw new Error("A generated fragment carries its name.");
  return name;
}

/**
 * The requests for a report's columns, in order: each column is the
 * report's root field under its own alias with its own date variables
 * (never written into the text), at most {@link REPORTS_PER_REQUEST} to a
 * request. Each column is a whole answer of its own, so a column's totals
 * come from that column alone (docs/plan.md, Report totals).
 */
export function columnRequests<Figures>(report: ColumnReport<Figures>, columns: readonly Record<string, string>[]): LedgerRequest[] {
  const name = fragmentName(report.fragment as TypedDocumentString<unknown, unknown>);
  const requests: LedgerRequest[] = [];
  for (let start = 0; start < columns.length; start += REPORTS_PER_REQUEST) {
    const batch = columns.slice(start, start + REPORTS_PER_REQUEST);
    const variables: Record<string, string> = {};
    const definitions: string[] = [];
    const fields = batch.map((column, index) => {
      const passed = report.argumentNames.map((argument) => {
        const variable = `${argument}${index}`;
        variables[variable] = column[argument];
        definitions.push(`$${variable}: Date!`);
        return `${argument}: $${variable}`;
      });
      return `  ${ALIAS_PREFIX}${index}: ${report.field}(${passed.join(", ")}) { ...${name} }`;
    });
    const operation = `query ${report.operationName}(${definitions.join(", ")}) {\n${fields.join("\n")}\n}\n${report.fragment.toString()}`;
    requests.push({ operation, variables });
  }
  return requests;
}

/** The columns' figures, in order, from the answers to {@link columnRequests}. */
export function columnFigures<Figures>(answers: readonly unknown[]): Figures[] {
  return answers.flatMap((answer) => {
    const byAlias = answer as Record<string, Figures>;
    return Object.keys(byAlias)
      .sort((first, second) => Number(first.slice(ALIAS_PREFIX.length)) - Number(second.slice(ALIAS_PREFIX.length)))
      .map((alias) => byAlias[alias]);
  });
}
