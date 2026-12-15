"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { Figures, ToggleLabel, type DisplaySign } from "@/components/reports/report-figures";
import { AMOUNT_CLASSES, CELL_CLASSES, DrillButton, INDENT_BASE_REM, INDENT_STEP_REM, ROW_CLASSES } from "@/components/reports/statement-cells";
import { COLUMN_LINES, useColumnResize } from "@/components/ui/column-resize";
import type { Amounts } from "@/lib/money/amounts";
import type { ByPayeeReport, PayeeFigure, PayeeRow, PayeeSection } from "@/lib/reports/by-payee";

const HEADING_CLASSES = `${CELL_CLASSES} relative overflow-hidden text-ellipsis whitespace-nowrap font-medium`;

type TableActions = {
  /** The sections and payees that are open. */
  openKeys: ReadonlySet<string>;
  onToggle: (key: string) => void;
  onDrill: (figure: PayeeFigure) => void;
};

/** A strong row: a section's heading or total, or *Net Income*. `figures` null leaves its amount out. */
function StrongRow({ label, figures, sign, rowClass = "" }: { label: ReactNode; figures: Amounts | null; sign: DisplaySign; rowClass?: string }) {
  return (
    <tr className={`${ROW_CLASSES} ${rowClass}`}>
      <td className={`${CELL_CLASSES} font-semibold`}>{label}</td>
      <td className={`${AMOUNT_CLASSES} font-semibold`}>{figures === null ? null : <Figures amounts={figures} sign={sign} total />}</td>
    </tr>
  );
}

/** A payee with its total, open or closed, then its accounts while it's open. */
function PayeeRows({ payee, sign, openKeys, onToggle, onDrill }: TableActions & { payee: PayeeRow; sign: DisplaySign }) {
  const open = openKeys.has(payee.key);
  return (
    <>
      <tr className={ROW_CLASSES}>
        <td className="py-1 pr-3 text-[var(--color-text-primary)]" style={{ paddingLeft: `${INDENT_BASE_REM}rem` }}>
          <ToggleLabel label={payee.label} open={open} onToggle={() => onToggle(payee.key)} strong={false} />
        </td>
        <td className={AMOUNT_CLASSES}>{payee.total === null ? null : <DrillButton amounts={payee.total} sign={sign} label={payee.label} onDrill={() => onDrill({ payeeKey: payee.key, account: null })} />}</td>
      </tr>
      {open
        ? payee.accounts.map((account) => (
            <tr key={account.name} className={ROW_CLASSES}>
              <td className="py-1 pr-3 text-[var(--color-text-primary)]" style={{ paddingLeft: `${INDENT_BASE_REM + 2 * INDENT_STEP_REM}rem` }}>
                {account.label}
              </td>
              <td className={AMOUNT_CLASSES}>
                <DrillButton amounts={account.figures} sign={sign} label={`${payee.label}, ${account.label}`} onDrill={() => onDrill({ payeeKey: payee.key, account: account.name })} />
              </td>
            </tr>
          ))
        : null}
    </>
  );
}

/** A section's heading (its total on it when closed), its payees, then *Total for* it. */
function SectionRows({ section, ...actions }: TableActions & { section: PayeeSection }) {
  const open = actions.openKeys.has(section.key);
  return (
    <>
      <StrongRow
        label={<ToggleLabel label={section.key} open={open} onToggle={() => actions.onToggle(section.key)} strong />}
        figures={open ? null : section.total}
        sign={section.sign}
        rowClass="bg-[var(--color-report-row-alt)]"
      />
      {open && section.payees.length === 0 ? (
        <tr className={ROW_CLASSES}>
          <td colSpan={2} className="py-1 pr-3 text-[var(--color-text-disabled)]" style={{ paddingLeft: `${INDENT_BASE_REM}rem` }}>
            {section.emptyNote}
          </td>
        </tr>
      ) : null}
      {open ? section.payees.map((payee) => <PayeeRows key={payee.key} payee={payee} sign={section.sign} {...actions} />) : null}
      {open && section.total !== null ? <StrongRow label={`Total for ${section.key}`} figures={section.total} sign={section.sign} /> : null}
    </>
  );
}

/**
 * *Income & Expenses by Payee* (docs/parity/by-payee.md): the old app's
 * table, a row per payee under Income and under Expenses, then Net Income.
 * A payee opens to its accounts; its total stays on its own row.
 */
export function ByPayeeTable({ report, ...actions }: TableActions & { report: ByPayeeReport }) {
  // Each heading's right edge resizes its column; Payee takes what's left.
  const columns = useColumnResize(`report:${usePathname()}`, 2, 0);
  return (
    <div className="overflow-x-auto">
      <table style={columns.tableStyle} className={`${COLUMN_LINES} w-full border-collapse text-sm`}>
        <colgroup>
          <col style={columns.columnStyle(0)} />
          <col style={columns.columnStyle(1)} />
        </colgroup>
        <thead>
          <tr className="border-y border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-accent)]">
            <th className={`${HEADING_CLASSES} text-left`}>
              Payee
              {columns.handle(0, "Payee")}
            </th>
            <th className={`${HEADING_CLASSES} text-right`}>
              Total
              {columns.handle(1, "Total")}
            </th>
          </tr>
        </thead>
        <tbody>
          {report.sections.map((section) => (
            <SectionRows key={section.key} section={section} {...actions} />
          ))}
          <StrongRow label="Net Income" figures={report.net} sign={1} rowClass="border-t border-t-[var(--color-divider-tertiary)] bg-[var(--color-report-row-alt)]" />
        </tbody>
      </table>
    </div>
  );
}
