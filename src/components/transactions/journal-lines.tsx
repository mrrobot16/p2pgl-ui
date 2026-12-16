"use client";

import { Copy, Trash2 } from "lucide-react";
import { Fragment } from "react";

import { useColumnResize } from "@/components/ui/column-resize";
import { FIELD_BASE_CLASSES } from "@/components/ui/field-styles";
import { Select, type SelectOption } from "@/components/ui/select";
import { formatAmount } from "@/lib/money/format-amount";
import { takesProject } from "@/lib/projects/projects";
import { amountLocked, blankLine, currencyTotals, lineFixed, projectOnNewLine, withAccount, type JournalLine, type KeptLine } from "@/lib/transactions/journal-entry";

const CELL = "border-l border-dotted border-[var(--color-divider-tertiary)] px-2 py-2";
const CELL_INPUT = `${FIELD_BASE_CLASSES} h-9 w-full rounded px-3 text-sm`;
const NOTE = "mt-1 block text-xs text-[var(--color-icon-secondary)]";

/** Under the total price's line, greyed whole (docs/parity/editing.md, part 2). */
const TOTAL_PRICE_NOTE = "This line has a total price, so it can't change. To change it, delete the transaction and enter it again.";

/** Over a greyed *Project* box, on a line that isn't income or an expense. */
const PROJECT_HINT = "A project goes on an income or expense line.";

type JournalLinesProperties = {
  lines: readonly JournalLine[];
  onChange: (lines: JournalLine[]) => void;
  accountOptions: SelectOption[];
  /** The entry's currency: the totals', and a line's without its own. */
  currency: string;
  /** Lines in several currencies: each shows its own, from these, and each currency has its total. */
  lineCurrencies?: string[] | null;
  /** A line's *+ Add new* (docs/parity/transactions.md), with the name typed; none for a key that may not open accounts. */
  onAddAccount?: (lineKey: string, name: string) => void;
  /** The projects a line can be given (docs/parity/projects.md): the *Project* column shows with them; null without. */
  projectOptions?: SelectOption[] | null;
  /** The project picker's *+ Add new*; none for a key that may not add projects. */
  onAddProject?: (lineKey: string, name: string) => void;
};

/** A saved line's cost and price, as the window writes them: `Cost $150.00`, `Price $1.10`, `Total price $110.00`. */
function keptText(kept: KeptLine | null): string | null {
  if (kept === null) return null;
  const parts = [kept.cost ? `Cost ${formatAmount(kept.cost)}` : null, kept.price ? `${kept.totalPrice ? "Total price" : "Price"} ${formatAmount(kept.price)}` : null];
  const text = parts.filter((part) => part !== null).join(", ");
  return text === "" ? null : text;
}

/**
 * The entry's lines, as the old form's table: #, Account, Debits, Credits,
 * Description, *Project* for a company that has projects (open on income
 * and expense lines only), a copy and a delete button; typing a debit clears the
 * line's credit and the other way round; the *Total* row adds each column
 * up exactly, one row for each currency. A saved line keeps what can't
 * change (docs/parity/editing.md, part 2): a cost or price greys its
 * amount; a total price or the bank's line greys its account and amount,
 * and can't be removed.
 */
export function JournalLines({ lines, onChange, accountOptions, currency, lineCurrencies = null, onAddAccount, projectOptions = null, onAddProject }: JournalLinesProperties) {
  const totals = currencyTotals(lines, currency);
  const shown = (total: { toFixed: () => string }, totalCurrency: string) => (totalCurrency ? formatAmount({ number: total.toFixed(), currency: totalCurrency }) : total.toFixed());
  const update = (key: string, patch: Partial<JournalLine>) => onChange(lines.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  const several = lineCurrencies !== null;
  const withProjects = projectOptions !== null;
  // Account, Debits, Credits (Currency and Project) resize from their headings' right edge; Description takes what's left.
  const columnCount = 7 + (several ? 1 : 0) + (withProjects ? 1 : 0);
  const description = several ? 5 : 4;
  const columns = useColumnResize(`journal-lines${several ? "-currencies" : ""}${withProjects ? "-projects" : ""}`, columnCount, description);
  const currencyOptions = (lineCurrencies ?? []).map((code) => ({ value: code, label: code }));

  return (
    <table style={columns.tableStyle} className="w-full table-fixed border-collapse text-sm">
      <colgroup>
        <col className="w-10" style={columns.columnStyle(0)} />
        {/* With *Project*, Account gives Description some of its room. */}
        <col className={withProjects ? "w-[28%]" : "w-[34%]"} style={columns.columnStyle(1)} />
        <col className="w-[14%]" style={columns.columnStyle(2)} />
        <col className="w-[14%]" style={columns.columnStyle(3)} />
        {several ? <col className="w-28" style={columns.columnStyle(4)} /> : null}
        <col style={columns.columnStyle(description)} />
        {withProjects ? <col className="w-[17%]" style={columns.columnStyle(description + 1)} /> : null}
        <col className="w-10" style={columns.columnStyle(columnCount - 2)} />
        <col className="w-10" style={columns.columnStyle(columnCount - 1)} />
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
          {several ? (
            <th className={`${CELL} relative py-3`}>
              Currency
              {columns.handle(4, "Currency")}
            </th>
          ) : null}
          <th className={`${CELL} py-3`}>Description</th>
          {withProjects ? (
            <th className={`${CELL} relative py-3`}>
              Project
              {columns.handle(description + 1, "Project")}
            </th>
          ) : null}
          <th colSpan={2}>
            <span className="sr-only">Line actions</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {lines.map((line, index) => {
          const fixed = lineFixed(line);
          const locked = amountLocked(line);
          const totalPrice = line.kept?.totalPrice === true;
          const kept = keptText(line.kept);
          const projectOpen = !fixed && takesProject(line.account);
          return (
            <Fragment key={line.key}>
              <tr className={`${totalPrice ? "" : "border-b"} border-[var(--color-divider-tertiary)] hover:bg-[var(--color-table-row-hover)]`}>
                <td className="px-2 py-2 text-center">{index + 1}</td>
                <td className="px-2 py-2">
                  <Select
                    value={line.account}
                    onChange={(account) => onChange(lines.map((other) => (other.key === line.key ? withAccount(other, account) : other)))}
                    options={accountOptions}
                    placeholder=""
                    size="sm"
                    allowCustomValue={false}
                    clearable={!fixed}
                    disabled={fixed}
                    onAddNew={onAddAccount && !fixed ? (name) => onAddAccount(line.key, name) : undefined}
                    inputAttributes={{ "aria-label": `Line ${index + 1} account` }}
                  />
                  {kept ? <span className={NOTE}>{kept}</span> : null}
                </td>
                <td className={CELL}>
                  <input
                    inputMode="decimal"
                    value={line.debit}
                    disabled={locked}
                    onChange={(event) => update(line.key, { debit: event.target.value, credit: event.target.value ? "" : line.credit })}
                    aria-label={`Line ${index + 1} debit`}
                    className={`${CELL_INPUT} text-right`}
                  />
                </td>
                <td className={CELL}>
                  <input
                    inputMode="decimal"
                    value={line.credit}
                    disabled={locked}
                    onChange={(event) => update(line.key, { credit: event.target.value, debit: event.target.value ? "" : line.debit })}
                    aria-label={`Line ${index + 1} credit`}
                    className={`${CELL_INPUT} text-right`}
                  />
                </td>
                {several ? (
                  <td className={CELL}>
                    <Select
                      value={line.currency || currency}
                      onChange={(chosen) => update(line.key, { currency: chosen })}
                      options={currencyOptions}
                      placeholder=""
                      size="sm"
                      allowCustomValue
                      disabled={locked}
                      emptyMessage={null}
                      inputAttributes={{ "aria-label": `Line ${index + 1} currency` }}
                    />
                  </td>
                ) : null}
                <td className={CELL}>
                  <input value={line.description} disabled={totalPrice} onChange={(event) => update(line.key, { description: event.target.value })} aria-label={`Line ${index + 1} description`} className={CELL_INPUT} />
                </td>
                {withProjects ? (
                  <td className={CELL} title={projectOpen || fixed ? undefined : PROJECT_HINT}>
                    {/* Only an income or expense line is given a project; any other, and a line that can't change, keeps the one it has. */}
                    <Select
                      value={line.project}
                      onChange={(project) => update(line.key, { project })}
                      options={projectOptions}
                      placeholder=""
                      size="sm"
                      allowCustomValue={false}
                      clearable
                      disabled={!projectOpen}
                      onAddNew={onAddProject && projectOpen ? (name) => onAddProject(line.key, name) : undefined}
                      inputAttributes={{ "aria-label": `Line ${index + 1} project` }}
                    />
                  </td>
                ) : null}
                <td className="px-1 text-center">
                  {/* A copy of a line that keeps a cost, a price or the bank's place would be a new one without them: none is offered. */}
                  {locked ? null : (
                    <button type="button" aria-label={`Copy line ${index + 1}`} onClick={() => onChange([...lines.slice(0, index + 1), { ...line, key: blankLine().key, kept: null, project: projectOnNewLine(line.account, line.project) }, ...lines.slice(index + 1)])} className="text-[var(--color-text-global)]">
                      <Copy className="h-5 w-5" aria-hidden="true" />
                    </button>
                  )}
                </td>
                <td className="px-1 text-center">
                  <button
                    type="button"
                    aria-label={`Delete line ${index + 1}`}
                    disabled={fixed}
                    onClick={() => onChange(lines.length > 1 ? lines.filter((other) => other.key !== line.key) : [blankLine()])}
                    className="text-[var(--color-text-global)] hover:text-[var(--color-negative)] disabled:cursor-not-allowed disabled:text-[var(--color-text-disabled)]"
                  >
                    <Trash2 className="h-5 w-5" aria-hidden="true" />
                  </button>
                </td>
              </tr>
              {totalPrice ? (
                <tr className="border-b border-[var(--color-divider-tertiary)]">
                  <td />
                  <td colSpan={columnCount - 1} className="px-2 pb-2 text-xs text-[var(--color-icon-secondary)]">
                    {TOTAL_PRICE_NOTE}
                  </td>
                </tr>
              ) : null}
            </Fragment>
          );
        })}
        {totals.map((total, index) => (
          <tr key={total.currency} className="border-b border-[var(--color-divider-tertiary)] font-semibold text-[var(--color-text-global)]">
            <td colSpan={2} className="px-2 py-3 text-right">
              {totals.length > 1 ? `Total ${total.currency}` : "Total"}
            </td>
            <td className="px-2 py-3 text-right tabular-nums" data-testid={index === 0 ? "debit-total" : undefined}>
              {shown(total.debit, total.currency)}
            </td>
            <td className="px-2 py-3 text-right tabular-nums" data-testid={index === 0 ? "credit-total" : undefined}>
              {shown(total.credit, total.currency)}
            </td>
            <td colSpan={columnCount - 4} />
          </tr>
        ))}
      </tbody>
    </table>
  );
}
