import { describe, expect, test } from "bun:test";

import { IncomeStatementFiguresFragmentDoc } from "@/graphql/generated/ledger/profit-and-loss";
import { FIELDS_PER_REQUEST, aliasedAnswers, aliasedRequests } from "@/lib/gl-node/aliased-requests";

const PROFIT_AND_LOSS = { operationName: "ProfitAndLossColumns", field: "incomeStatement", fragment: IncomeStatementFiguresFragmentDoc, arguments: [{ name: "from", type: "Date!" }, { name: "to", type: "Date!" }] } as const;

function months(count: number): Record<string, string>[] {
  return Array.from({ length: count }, (unused, index) => {
    const month = String(index + 1).padStart(2, "0");
    return { from: `2026-${month}-01`, to: `2026-${month}-28` };
  });
}

describe("aliasedRequests", () => {
  test("one report per column under its own alias, the dates as variables, the generated fragment after", () => {
    const [request] = aliasedRequests(PROFIT_AND_LOSS, months(2));
    expect(request.operation).toStartWith(
      "query ProfitAndLossColumns($from0: Date!, $to0: Date!, $from1: Date!, $to1: Date!) {\n" +
        "  field0: incomeStatement(from: $from0, to: $to0) { ...IncomeStatementFigures }\n" +
        "  field1: incomeStatement(from: $from1, to: $to1) { ...IncomeStatementFigures }\n}\n"
    );
    expect(request.operation).toContain("fragment IncomeStatementFigures on IncomeStatement");
    expect(request.variables).toEqual({ from0: "2026-01-01", to0: "2026-01-28", from1: "2026-02-01", to1: "2026-02-28" });
  });

  test("at most seven reports to a request, gl-node's query cost", () => {
    const requests = aliasedRequests(PROFIT_AND_LOSS, months(12).concat(months(1)));
    expect(requests.map((request) => request.operation.match(/incomeStatement\(/g)?.length)).toEqual([FIELDS_PER_REQUEST, 13 - FIELDS_PER_REQUEST]);
    expect(requests[1].variables.from0).toBe("2026-08-01");
  });
});

test("optional arguments go as null, with their own types", () => {
  const [request] = aliasedRequests(
    { operationName: "Entries", field: "journal", fragment: IncomeStatementFiguresFragmentDoc, arguments: [{ name: "account", type: "String!" }, { name: "from", type: "Date" }, { name: "offset", type: "Int!" }] },
    [{ account: "Assets:Bank", offset: 5000 }]
  );
  expect(request.operation).toStartWith("query Entries($account0: String!, $from0: Date, $offset0: Int!) {\n  field0: journal(account: $account0, from: $from0, offset: $offset0)");
  expect(request.variables).toEqual({ account0: "Assets:Bank", from0: null, offset0: 5000 });
});

describe("aliasedAnswers", () => {
  test("gives the columns back in order, across requests", () => {
    const answers = [{ field1: "February", field0: "January" }, { field0: "March" }];
    expect(aliasedAnswers(answers)).toEqual(["January", "February", "March"]);
  });
});
