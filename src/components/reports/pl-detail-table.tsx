"use client";

import type { ReactNode } from "react";

import { Figures, ToggleLabel } from "@/components/reports/report-figures";
import { Badge } from "@/components/ui/badge";
import { COLUMN_LINES, useColumnResize } from "@/components/ui/column-resize";
import type { Amounts } from "@/lib/money/amounts";
import { formatAmount } from "@/lib/money/format-amount";
import { formatShortDate } from "@/lib/reports/dates";
import type { AccountNames } from "@/lib/accounts/account-display";
import type { DetailRow } from "@/lib/reports/pl-detail";
import { entryReference } from "@/lib/transactions/entry-metadata";
import { accountTitle, otherAccountCell } from "@/lib/transactions/transaction-rows";

// The statement table's look (report-table.tsx): its row lines, cells and header.
const ROW_CLASSES = "border-b border-[var(--color-container-background-secondary)]";
const CELL_CLASSES = "px-3 py-1 align-top text-[var(--color-text-primary)]";
const AMOUNT_CLASSES = `${CELL_CLASSES} text-right tabular-nums`;
const HEADER_CELL = `${CELL_CLASSES} relative overflow-hidden text-ellipsis whitespace-nowrap text-left font-medium`;
// Accounts start 1.5rem in and go 1.5rem further per level, as on the Profit and Loss.
const INDENT_BASE_REM = 1.5;
const INDENT_STEP_REM = 1.5;
// What's left of a row after its label: Date to Split, under the label.
const LABEL_SPAN = 5;

const HEADINGS = ["Date", "No.", "Payee", "Memo", "Split", "Amount", "Balance"] as const;
// Starting widths, until a column is resized; Memo takes what's left.
const WIDTHS = ["11%", "8%", "15%", undefined, "17%", "12%", "12%"] as const;
const MEMO = 3;

function indent(depth: number): string {
  return `${INDENT_BASE_REM + depth * INDENT_STEP_REM}rem`;
}

/** A row's label and its figure in the Amount column (a collapsed heading's total, a *Total for* line). */
function LabelledRow({ label, figures, rowClass = "", strong = "", depth }: { label: ReactNode; figures: Amounts | null; rowClass?: string; strong?: string; depth: number | null }) {
  return (
    <tr className={`${ROW_CLASSES} ${rowClass}`}>
      <td colSpan={LABEL_SPAN} className={`${CELL_CLASSES} ${strong}`} style={depth === null ? undefined : { paddingLeft: indent(depth) }}>
        {label}
      </td>
      <td className={`${AMOUNT_CLASSES} ${strong}`}>{figures === null ? null : <Figures amounts={figures} sign={1} total />}</td>
      <td className={CELL_CLASSES} />
    </tr>
  );
}

function LineRow({ row, names, onOpen }: { row: Extract<DetailRow, { kind: "line" }>; names: AccountNames; onOpen: (txid: string) => void }) {
  const { line } = row;
  const date = formatShortDate(line.date);
  const reference = entryReference(line.entryMetadata);
  return (
    <tr onClick={() => onOpen(line.txid)} className={`${ROW_CLASSES} cursor-pointer hover:bg-[var(--color-table-row-hover)]`}>
      <td className={`${CELL_CLASSES} whitespace-nowrap`}>
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onOpen(line.txid);
          }}
          aria-label={`${date}: open this transaction`}
          className="text-[var(--color-link-text)] hover:underline"
        >
          {date}
        </button>
        {line.flag === "!" ? (
          <Badge variant="warning" size="sm" className="ml-2">
            Needs review
          </Badge>
        ) : null}
      </td>
      <td className={`${CELL_CLASSES} truncate`} title={reference || undefined}>
        {reference}
      </td>
      <td className={`${CELL_CLASSES} truncate`}>{line.payee}</td>
      <td className={CELL_CLASSES}>{line.narration}</td>
      <td className={`${CELL_CLASSES} truncate`} title={line.otherAccounts.map((other) => accountTitle(other, names)).join(", ")}>
        {otherAccountCell(line.otherAccounts, names)}
      </td>
      <td className={`${AMOUNT_CLASSES} whitespace-nowrap`}>{formatAmount(row.amount)}</td>
      <td className={`${AMOUNT_CLASSES} whitespace-nowrap`}>
        {row.balance ? formatAmount(row.balance) : null}
        {line.exact ? null : <span className="block text-xs text-[var(--color-icon-secondary)]">(rounded)</span>}
      </td>
    </tr>
  );
}

type PlDetailTableProperties = {
  rows: readonly DetailRow[];
  /** The names the accounts show, as typed. */
  names: AccountNames;
  onToggle: (key: string) => void;
  /** Opens a line's entry. */
  onOpen: (txid: string) => void;
};

/**
 * The report's one table, QuickBooks' (docs/parity/pl-detail.md): the
 * headings once at the top; each account a heading row, its lines oldest
 * first, then *Total for* it, so the columns line up across every account.
 */
export function PlDetailTable({ rows, names, onToggle, onOpen }: PlDetailTableProperties) {
  // Each heading's right edge resizes its column, one set of widths for the whole report; Memo takes what's left.
  const columns = useColumnResize("pl-detail", HEADINGS.length, MEMO);
  return (
    <div className="overflow-x-auto">
      <table style={columns.tableStyle} className={`${COLUMN_LINES} w-full min-w-[760px] table-fixed border-collapse text-sm`}>
        <colgroup>
          {HEADINGS.map((heading, index) => (
            <col key={heading} style={columns.columnStyle(index, WIDTHS[index] ? { width: WIDTHS[index] } : undefined)} />
          ))}
        </colgroup>
        <thead>
          <tr className="border-y border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-accent)]">
            {HEADINGS.map((heading, index) => (
              <th key={heading} className={`${HEADER_CELL} ${index >= HEADINGS.length - 2 ? "text-right" : ""}`}>
                {heading}
                {columns.handle(index, heading)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            if (row.kind === "line") return <LineRow key={row.key} row={row} names={names} onOpen={onOpen} />;
            if (row.kind === "section") {
              return (
                <LabelledRow
                  key={row.key}
                  label={<ToggleLabel label={row.label} open={!row.collapsed} onToggle={() => onToggle(row.key)} strong />}
                  figures={row.collapsed ? row.figures : null}
                  rowClass="bg-[var(--color-report-row-alt)]"
                  strong="font-semibold"
                  depth={null}
                />
              );
            }
            if (row.kind === "account") {
              return <LabelledRow key={row.key} label={<ToggleLabel label={row.label} open={!row.collapsed} onToggle={() => onToggle(row.key)} strong={false} />} figures={row.collapsed ? row.figures : null} depth={row.depth} />;
            }
            if (row.kind === "total") return <LabelledRow key={row.key} label={row.label} figures={row.figures} strong="font-semibold" depth={row.strong ? null : row.depth} />;
            return <LabelledRow key={row.key} label={row.label} figures={row.figures} rowClass="border-t border-t-[var(--color-divider-tertiary)] bg-[var(--color-report-row-alt)]" strong="font-semibold" depth={null} />;
          })}
        </tbody>
      </table>
    </div>
  );
}
