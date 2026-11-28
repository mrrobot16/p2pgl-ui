import { describe, expect, test } from "bun:test";

import { IncomeStatementFiguresFragmentDoc } from "@/graphql/generated/ledger";
import { REPORTS_PER_REQUEST, columnFigures, columnRequests } from "@/lib/reports/column-requests";

const PROFIT_AND_LOSS = { operationName: "ProfitAndLossColumns", field: "incomeStatement", fragment: IncomeStatementFiguresFragmentDoc, argumentNames: ["from", "to"] } as const;

function months(count: number): Record<string, string>[] {
  return Array.from({ length: count }, (unused, index) => {
    const month = String(index + 1).padStart(2, "0");
    return { from: `2026-${month}-01`, to: `2026-${month}-28` };
  });
}

describe("columnRequests", () => {
  test("one report per column under its own alias, the dates as variables, the generated fragment after", () => {
    const [request] = columnRequests(PROFIT_AND_LOSS, months(2));
    expect(request.operation).toStartWith(
      "query ProfitAndLossColumns($from0: Date!, $to0: Date!, $from1: Date!, $to1: Date!) {\n" +
        "  column0: incomeStatement(from: $from0, to: $to0) { ...IncomeStatementFigures }\n" +
        "  column1: incomeStatement(from: $from1, to: $to1) { ...IncomeStatementFigures }\n}\n"
    );
    expect(request.operation).toContain("fragment IncomeStatementFigures on IncomeStatement");
    expect(request.variables).toEqual({ from0: "2026-01-01", to0: "2026-01-28", from1: "2026-02-01", to1: "2026-02-28" });
  });

  test("at most seven reports to a request, gl-node's query cost", () => {
    const requests = columnRequests(PROFIT_AND_LOSS, months(12).concat(months(1)));
    expect(requests.map((request) => request.operation.match(/incomeStatement\(/g)?.length)).toEqual([REPORTS_PER_REQUEST, 13 - REPORTS_PER_REQUEST]);
    expect(requests[1].variables.from0).toBe("2026-08-01");
  });
});

describe("columnFigures", () => {
  test("gives the columns back in order, across requests", () => {
    const answers = [{ column1: "February", column0: "January" }, { column0: "March" }];
    expect(columnFigures(answers)).toEqual(["January", "February", "March"]);
  });
});
