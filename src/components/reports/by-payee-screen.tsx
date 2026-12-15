"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { ByPayeeTable } from "@/components/reports/by-payee-table";
import { ReportBody } from "@/components/reports/report-body";
import { PeriodFilters, replaceReportQuery } from "@/components/reports/report-filters";
import { ReportFrame } from "@/components/reports/report-frame";
import { ByPayeeDocument, type ByPayeeQuery } from "@/graphql/generated/ledger/by-payee";
import { accountNames } from "@/lib/accounts/account-display";
import { useCompanies } from "@/lib/companies/use-companies";
import { GlNodeError } from "@/lib/gl-node/client";
import { useLedgerQueries } from "@/lib/gl-node/use-ledger-query";
import { SECTION_KEYS, byPayeeReport, findPayeeFigure, openableKeys, type PayeeFigure } from "@/lib/reports/by-payee";
import { endsBeforeItStarts } from "@/lib/reports/cash-flows";
import { formatDateRange } from "@/lib/reports/dates";
import { EARLIEST_DATE, LATEST_DATE, periodQuery, readPeriodFilter } from "@/lib/reports/report-period";

// Loaded when a figure is clicked: the report stays within its first-load budget.
const ReportDrillDown = dynamic(() => import("@/components/reports/report-drill-down").then((loaded) => loaded.ReportDrillDown), { ssr: false });

const PATH = "/app/reports/by-payee";

/** gl-node refuses a period with more than 1,000 payees. */
function hasTooManyPayees(error: unknown): boolean {
  return error instanceof GlNodeError && error.code === "TOO_MANY_GROUPS";
}

export function ByPayeeScreen() {
  // useSearchParams needs a boundary in a static export.
  return (
    <Suspense fallback={null}>
      <ByPayeeContent />
    </Suspense>
  );
}

/**
 * By Payee (docs/parity/by-payee.md, gl-node 0.10.0): the period's income
 * and expenses, a row per payee, each opening to its accounts; a figure
 * opens the payee's entries behind it. One request.
 */
function ByPayeeContent() {
  const searchParameters = useSearchParams();
  const { active } = useCompanies();
  const filter = readPeriodFilter(new URLSearchParams(searchParameters.toString()));
  const query = periodQuery(filter);
  const { from, to } = filter.range;
  const range = { from: from ?? EARLIEST_DATE, to: to ?? LATEST_DATE };
  // gl-node refuses such a range: nothing is asked, and the card says why.
  const inverted = endsBeforeItStarts(filter.range);
  const asked = { query, range, dateLine: formatDateRange(from, to) };
  const sent = useLedgerQueries(inverted ? [] : [{ operation: ByPayeeDocument.toString(), variables: range }], asked);
  const data = inverted ? null : ((sent.data?.[0] as ByPayeeQuery | undefined) ?? null);
  const answer = { ...sent, data };
  // While a new period loads, the last answer stays under its own dates.
  const shown = data === null ? asked : (sent.askedWith ?? asked);
  const report = data ? byPayeeReport(data.groupedIncomeStatement, accountNames(data.accounts)) : null;
  const refusal = inverted ? "From is after To. Choose an earlier From date." : hasTooManyPayees(answer.error) ? "This period has too many payees to show. Choose a shorter period." : null;

  // The sections start open and the payees closed, those of another period too.
  const [openKeys, setOpenKeys] = useState<ReadonlySet<string>>(() => new Set(SECTION_KEYS));
  const toggle = (key: string) =>
    setOpenKeys((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  // The figure drilled into, and the period it was opened under: another period shows the summary again.
  const [drill, setDrill] = useState<(PayeeFigure & { query: string }) | null>(null);
  const drilled = drill !== null && drill.query === query && shown.query === query && report !== null ? findPayeeFigure(report, drill) : null;

  return (
    <ReportFrame
      report="by-payee"
      title="By Payee"
      heading="Income & Expenses by Payee"
      query={query}
      companyLabel={active?.label ?? ""}
      dateLine={shown.dateLine}
      receivedAt={data === null ? null : answer.receivedAt}
      updating={answer.loading && report !== null}
      treeControls={drilled !== null || report === null || report.empty ? null : { onExpandAll: () => setOpenKeys(new Set(openableKeys(report))), onCollapseAll: () => setOpenKeys(new Set()) }}
      filters={<PeriodFilters filter={filter} onChange={(next) => replaceReportQuery(PATH, periodQuery(next))} />}
    >
      {refusal !== null ? (
        <p role="alert" className="py-8 text-center text-sm text-[var(--color-text-primary)]">
          {refusal}
        </p>
      ) : (
        <ReportBody
          columnCount={1}
          answer={answer}
          nodeUrl={active?.nodeUrl ?? ""}
          roundedNote={report !== null && !report.exact ? "The node rounded some figures once, so the totals they're in are left out: adding rounded figures up could be off. Net Income is the node's own." : null}
        >
          {report === null ? null : drilled !== null ? (
            <ReportDrillDown
              reportTitle="By Payee"
              section={{
                kind: "section",
                key: drilled.payee.key,
                label: drilled.payee.label,
                nodes: drilled.accounts.map(({ name, label, figures }) => ({ name, label, depth: 0, own: [[...figures]], children: [], total: [[...figures]] })),
                total: [drilled.total ?? []],
                sign: drilled.section.sign
              }}
              columnIndex={0}
              columnLabel={null}
              range={shown.range}
              showTotals={drilled.total !== null}
              payee={drilled.payee.payee}
              nodeUrl={active?.nodeUrl ?? ""}
              onBack={() => setDrill(null)}
            />
          ) : report.empty ? (
            <p className="py-6 text-center text-sm text-[var(--color-text-disabled)]">No income or expense activity in this period.</p>
          ) : (
            <ByPayeeTable report={report} openKeys={openKeys} onToggle={toggle} onDrill={(figure) => setDrill({ ...figure, query: shown.query })} />
          )}
        </ReportBody>
      )}
    </ReportFrame>
  );
}
