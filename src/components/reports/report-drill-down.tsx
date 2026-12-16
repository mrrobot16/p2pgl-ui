"use client";

import { ArrowLeft } from "lucide-react";
import { useEffect, useRef } from "react";

import type { SectionBlock } from "@/components/reports/report-table";
import { COLUMN_LINES, useColumnResize } from "@/components/ui/column-resize";
import { Skeleton } from "@/components/ui/skeleton";
import { RetryButton } from "@/components/ui/retry-button";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { negateAmounts, type Amount, type Amounts } from "@/lib/money/amounts";
import { formatAmount } from "@/lib/money/format-amount";
import { formatShortDate } from "@/lib/reports/dates";
import { drillAccounts, drillEntries, entriesOfPayee, type DrillAccount } from "@/lib/reports/drill-down";
import { useDrillEntries, type DrillRange } from "@/lib/reports/use-drill-entries";

const CELL_CLASSES = "px-3 py-1 text-[var(--color-text-primary)]";
const HEADING_CLASSES = `${CELL_CLASSES} relative overflow-hidden text-ellipsis whitespace-nowrap font-medium`;
const SKELETON_ROWS = 4;

function shownAmounts(amounts: Amounts, sign: 1 | -1): string[] {
  return (sign === -1 ? negateAmounts(amounts) : amounts).map((amount) => formatAmount(amount));
}

/** One line per currency; `0.00` for nothing (no currency to name). */
function FigureLines({ amounts, sign }: { amounts: Amounts; sign: 1 | -1 }) {
  if (amounts.length === 0) return <>0.00</>;
  return (
    <>
      {shownAmounts(amounts, sign).map((text) => (
        <span key={text} className="block whitespace-nowrap">
          {text}
        </span>
      ))}
    </>
  );
}

function shownAmount(amount: Amount, sign: 1 | -1): string {
  return shownAmounts([amount], sign)[0];
}

/** `sign` shows the report's figures, `entrySign` the entries' own amounts. */
type AccountBlockProperties = { account: DrillAccount; entries: ReturnType<typeof drillEntries>; sign: 1 | -1; entrySign: 1 | -1 };

/** An account's heading with the report's figure for it, then its entries and their Total (the same figure). */
function AccountBlock({ account, entries, sign, entrySign }: AccountBlockProperties) {
  // Each heading's right edge resizes its column, in every account's table at once; Description takes what's left.
  const columns = useColumnResize("report-drill-down", 4, 1);
  return (
    <section aria-label={account.title} className="mb-7">
      <div className="mb-1 flex items-baseline justify-between border-b-2 border-[var(--color-divider-tertiary)] pb-1 font-semibold text-[var(--color-text-primary)]">
        <h3>{account.title}</h3>
        <span className="text-right tabular-nums">
          <FigureLines amounts={account.total} sign={sign} />
        </span>
      </div>
      {entries.length === 0 ? (
        <p className="py-2 text-xs text-[var(--color-text-disabled)]">No transactions in this period.</p>
      ) : (
        <table style={columns.tableStyle} className={`${COLUMN_LINES} w-full border-collapse text-sm`}>
          <colgroup>
            <col style={columns.columnStyle(0)} />
            <col style={columns.columnStyle(1)} />
            <col style={columns.columnStyle(2)} />
            <col style={columns.columnStyle(3)} />
          </colgroup>
          <thead>
            <tr className="border-b border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-accent)]">
              <th className={`${HEADING_CLASSES} text-left`}>
                Date
                {columns.handle(0, "Date")}
              </th>
              <th className={`${HEADING_CLASSES} text-left`}>
                Description
                {columns.handle(1, "Description")}
              </th>
              <th className={`${HEADING_CLASSES} text-left`}>
                Ref #
                {columns.handle(2, "Ref #")}
              </th>
              <th className={`${HEADING_CLASSES} text-right`}>
                Amount
                {columns.handle(3, "Amount")}
              </th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.key} className="border-b border-[var(--color-container-background-secondary)]">
                <td className={`${CELL_CLASSES} whitespace-nowrap`}>{formatShortDate(entry.date)}</td>
                <td className={CELL_CLASSES}>{entry.description || "—"}</td>
                {entry.reference === "" ? <td className="px-3 py-1 text-[var(--color-text-disabled)]">—</td> : <td className={CELL_CLASSES}>{entry.reference}</td>}
                <td className={`${CELL_CLASSES} whitespace-nowrap text-right tabular-nums`}>{shownAmount(entry.amount, entrySign)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-[var(--color-divider-tertiary)]">
              <td colSpan={3} className={`${CELL_CLASSES} font-semibold`}>
                Total
              </td>
              <td className={`${CELL_CLASSES} text-right font-semibold tabular-nums`}>
                <FigureLines amounts={account.total} sign={sign} />
              </td>
            </tr>
          </tfoot>
        </table>
      )}
    </section>
  );
}

type ReportDrillDownProperties = {
  reportTitle: string;
  section: SectionBlock;
  columnIndex: number;
  /** The column's heading, when the report has more than one. */
  columnLabel: string | null;
  range: DrillRange;
  /** False when gl-node marked the report inexact: the section total, added up from its rows, is left out. */
  showTotals: boolean;
  /** Only this payee's entries (null: those without one), for a report by payee; left out, every entry. */
  payee?: string | null;
  /** Only this project's lines (null: those without one), for the report by project; left out, every line. */
  project?: string | null;
  nodeUrl: string;
  onBack: () => void;
};

/**
 * The entries behind a section's figures, in place of the summary (the
 * old app's drill-down): *Back to Summary* › report › section, then a
 * block per account with a figure of its own, and the section's total.
 * Every total is the report's own figure: the entries listed are never
 * added up (they come in pages, from other requests).
 */
export function ReportDrillDown({ reportTitle, section, columnIndex, columnLabel, range, showTotals, payee, project, nodeUrl, onBack }: ReportDrillDownProperties) {
  const accounts = drillAccounts(section.nodes, columnIndex);
  const loaded = useDrillEntries(
    accounts.map((account) => account.name),
    range,
    project !== undefined
  );
  const entriesOf = (account: string) => {
    const entries = loaded.entries?.get(account) ?? [];
    return drillEntries(account, payee === undefined ? entries : entriesOfPayee(entries, payee), project);
  };
  const backButton = useRef<HTMLButtonElement>(null);
  // The figure clicked is gone: keyboard focus goes to the way back.
  useEffect(() => backButton.current?.focus(), []);

  return (
    <div>
      <nav aria-label="Drill-down" className="mb-5 flex flex-wrap items-center gap-2 border-b border-[var(--color-divider-tertiary)] pb-3 text-sm">
        <button ref={backButton} type="button" onClick={onBack} className="flex items-center gap-1.5 text-[var(--color-link-text)] hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Summary
        </button>
        <span aria-hidden="true" className="text-[var(--color-icon-secondary)]">
          ›
        </span>
        <span className="text-[var(--color-icon-secondary)]">{reportTitle}</span>
        <span aria-hidden="true" className="text-[var(--color-icon-secondary)]">
          ›
        </span>
        <span className="font-medium text-[var(--color-text-primary)]">{columnLabel ? `${section.label}, ${columnLabel}` : section.label}</span>
      </nav>

      {loaded.error !== null ? (
        <div role="alert" className="flex flex-col items-center gap-3 py-8 text-center">
          <p className="text-sm text-[var(--color-negative)]">{connectionErrorMessage(loaded.error, nodeUrl)}</p>
          <RetryButton error={loaded.error} onRetry={loaded.retry} />
        </div>
      ) : loaded.entries === null ? (
        <div role="status" aria-label="Loading the entries" className="flex flex-col gap-3">
          {Array.from({ length: SKELETON_ROWS }, (unused, index) => (
            <Skeleton key={index} className="h-4 w-full rounded" />
          ))}
        </div>
      ) : (
        <>
          {accounts.map((account) => (
            <AccountBlock key={account.name} account={account} entries={entriesOf(account.name)} sign={section.sign} entrySign={section.entrySign ?? section.sign} />
          ))}
          {(section.extraRows ?? []).map((extra) => (
            <div key={extra.key} className="mb-7 flex items-baseline justify-between border-b-2 border-[var(--color-divider-tertiary)] pb-1 font-semibold text-[var(--color-text-primary)]">
              <span>{extra.label}</span>
              <span className="text-right tabular-nums">
                <FigureLines amounts={extra.figures[columnIndex] ?? []} sign={section.sign} />
              </span>
            </div>
          ))}
          {showTotals || section.totalFromNode ? (
            <div className="mt-2 flex items-baseline justify-between border-t-2 border-[var(--color-divider-tertiary)] pt-2 font-bold text-[var(--color-text-primary)]">
              <span>{section.totalLabel ?? `Total ${section.label}`}</span>
              <span className="text-right tabular-nums">
                <FigureLines amounts={section.total[columnIndex] ?? []} sign={section.sign} />
              </span>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
