import type { ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { RetryButton } from "@/components/ui/retry-button";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import type { LedgerQueryState } from "@/lib/gl-node/use-ledger-query";

const SKELETON_ROWS = 8;
// More would run past the card while a report of many columns loads.
const MAXIMUM_SKELETON_COLUMNS = 5;

function ReportNote({ text, printed = true }: { text: string; printed?: boolean }) {
  return (
    <p role="note" className={`${printed ? "" : "no-print"} mb-4 rounded border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-secondary)] px-3 py-2 text-xs text-[var(--color-text-primary)]`}>
      {text}
    </p>
  );
}

type ReportBodyProperties = {
  columnCount: number;
  answer: LedgerQueryState<unknown, unknown>;
  nodeUrl: string;
  /** Said when gl-node marked the answer inexact (the totals the screen adds up are left out); null otherwise. */
  roundedNote: string | null;
  /** Said when the range needs more columns than are shown. */
  limitNote?: string | null;
  /** Said when the statement's parts don't add up (the Statement of Cash Flows). */
  differenceNote?: string | null;
  /** The report itself, once an answer is in. */
  children: ReactNode;
};

/**
 * What the card shows under its heading: skeleton rows until the first
 * answer, the failure with *Try again*, or the report (with a note when
 * gl-node rounded a figure, its parts don't add up, or not every column
 * fits).
 */
export function ReportBody({ columnCount, answer, nodeUrl, roundedNote, limitNote = null, differenceNote = null, children }: ReportBodyProperties) {
  if (answer.error !== null) {
    return (
      <div role="alert" className="flex flex-col items-center gap-3 py-8 text-center">
        <p className="text-sm text-[var(--color-negative)]">{connectionErrorMessage(answer.error, nodeUrl)}</p>
        <RetryButton error={answer.error} onRetry={answer.retry} />
      </div>
    );
  }

  if (answer.data === null) {
    return (
      <div role="status" aria-label="Loading the report">
        <div className="mb-1 h-[30px] border-y border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-accent)]" />
        {Array.from({ length: SKELETON_ROWS }, (unused, index) => (
          <div key={index} className="flex h-[29px] items-center justify-between gap-6 px-3">
            <Skeleton className="h-3.5 w-48 rounded" />
            <div className="flex gap-6">
              {Array.from({ length: Math.min(columnCount, MAXIMUM_SKELETON_COLUMNS) }, (unusedColumn, column) => (
                <Skeleton key={column} className="h-3.5 w-20 rounded" />
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <>
      {/* Past the column limit the table isn't printed, so neither is its note. */}
      {limitNote ? <ReportNote text={limitNote} printed={false} /> : null}
      {roundedNote ? <ReportNote text={roundedNote} /> : null}
      {differenceNote ? <ReportNote text={differenceNote} /> : null}
      {children}
    </>
  );
}
