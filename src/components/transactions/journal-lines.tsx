"use client";

import { Copy, Trash2 } from "lucide-react";

import { useColumnResize } from "@/components/ui/column-resize";
import { FIELD_BASE_CLASSES } from "@/components/ui/field-styles";
import { Select, type SelectOption } from "@/components/ui/select";
import { formatAmount } from "@/lib/money/format-amount";
import { blankLine, columnTotals, type JournalLine } from "@/lib/transactions/journal-entry";

const CELL = "border-l border-dotted border-[var(--color-divider-tertiary)] px-2 py-2";
const CELL_INPUT = `${FIELD_BASE_CLASSES} h-9 w-full rounded px-3 text-sm`;

type JournalLinesProperties = {
  lines: JournalLine[];
  onChange: (lines: JournalLine[]) => void;
  accountOptions: SelectOption[];
  /** The entry's currency, for the totals. */
  currency: string;
  /** A line's *+ Add new* (docs/parity/transactions.md), with the name typed; none for a key that may not open accounts. */
  onAddAccount?: (lineKey: string, name: string) => void;
};

/**
 * The entry's lines, as the old form's table: #, Account, Debits, Credits,
 * a copy and a delete button; typing a debit clears the line's credit and
 * the other way round; the *Total* row adds each column up exactly.
 */
export function JournalLines({ lines, onChange, accountOptions, currency, onAddAccount }: JournalLinesProperties) {
  const totals = columnTotals(lines);
  const shown = (total: { toFixed: () => string }) => (currency ? formatAmount({ number: total.toFixed(), currency }) : total.toFixed());
  const update = (key: string, patch: Partial<JournalLine>) => onChange(lines.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  // Account, Debits and Credits resize from their headings' right edge; the space after Credits takes what's left.
  const columns = useColumnResize("journal-lines", 7, 4);

  return (
    <table style={columns.tableStyle} className="w-full table-fixed border-collapse text-sm">
      <colgroup>
        <col className="w-10" style={columns.columnStyle(0)} />
        <col className="w-[40%]" style={columns.columnStyle(1)} />
        <col className="w-[16%]" style={columns.columnStyle(2)} />
        <col className="w-[16%]" style={columns.columnStyle(3)} />
        <col style={columns.columnStyle(4)} />
        <col className="w-10" style={columns.columnStyle(5)} />
        <col className="w-10" style={columns.columnStyle(6)} />
      </colgroup>
      <thead>
        <tr className="border-b-2 border-[var(--color-divider-tertiary)] text-left text-xs font-semibold uppercase text-[var(--color-text-global)]">
          <th className="px-2 py-3 text-center">#</th>
          <th className="relative px-2 py-3">
            Account
            {columns.handle(1, "Account")}
          </th>
          <th className={`${CELL} relative py-3 text-right`}>
            Debits
            {columns.handle(2, "Debits")}
          </th>
          <th className={`${CELL} relative py-3 text-right`}>
            Credits
            {columns.handle(3, "Credits")}
          </th>
          <th aria-hidden="true" />
          <th colSpan={2}>
            <span className="sr-only">Line actions</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {lines.map((line, index) => (
          <tr key={line.key} className="border-b border-[var(--color-divider-tertiary)] hover:bg-[var(--color-table-row-hover)]">
            <td className="px-2 py-2 text-center">{index + 1}</td>
            <td className="px-2 py-2">
              <Select
                value={line.account}
                onChange={(account) => update(line.key, { account })}
                options={accountOptions}
                placeholder=""
                size="sm"
                allowCustomValue={false}
                clearable
                onAddNew={onAddAccount ? (name) => onAddAccount(line.key, name) : undefined}
                inputAttributes={{ "aria-label": `Line ${index + 1} account` }}
              />
            </td>
            <td className={CELL}>
              <input
                inputMode="decimal"
                value={line.debit}
                onChange={(event) => update(line.key, { debit: event.target.value, credit: event.target.value ? "" : line.credit })}
                aria-label={`Line ${index + 1} debit`}
                className={`${CELL_INPUT} text-right`}
              />
            </td>
            <td className={CELL}>
              <input
                inputMode="decimal"
                value={line.credit}
                onChange={(event) => update(line.key, { credit: event.target.value, debit: event.target.value ? "" : line.debit })}
                aria-label={`Line ${index + 1} credit`}
                className={`${CELL_INPUT} text-right`}
              />
            </td>
            <td />
            <td className="px-1 text-center">
              <button type="button" aria-label={`Copy line ${index + 1}`} onClick={() => onChange([...lines.slice(0, index + 1), { ...line, key: blankLine().key }, ...lines.slice(index + 1)])} className="text-[var(--color-text-global)]">
                <Copy className="h-5 w-5" aria-hidden="true" />
              </button>
            </td>
            <td className="px-1 text-center">
              <button
                type="button"
                aria-label={`Delete line ${index + 1}`}
                onClick={() => onChange(lines.length > 1 ? lines.filter((other) => other.key !== line.key) : [blankLine()])}
                className="text-[var(--color-text-global)] hover:text-[var(--color-negative)]"
              >
                <Trash2 className="h-5 w-5" aria-hidden="true" />
              </button>
            </td>
          </tr>
        ))}
        <tr className="border-b border-[var(--color-divider-tertiary)] font-semibold text-[var(--color-text-global)]">
          <td colSpan={2} className="px-2 py-3 text-right">
            Total
          </td>
          <td className="px-2 py-3 text-right tabular-nums" data-testid="debit-total">
            {shown(totals.debit)}
          </td>
          <td className="px-2 py-3 text-right tabular-nums" data-testid="credit-total">
            {shown(totals.credit)}
          </td>
          <td colSpan={3} />
        </tr>
      </tbody>
    </table>
  );
}
