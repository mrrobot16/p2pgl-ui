"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { FieldFrame } from "@/components/ui/field-frame";
import { FilterSelect } from "@/components/ui/filter-select";
import { InputField } from "@/components/ui/input-field";
import { shownPath } from "@/lib/accounts/account-display";
import { accountType } from "@/lib/accounts/account-types";
import { chartName, ledgerKind, transactionsFromChoices, type ChartRow, type TransactionsFrom } from "@/lib/banking/bank-to-chart";
import { bankAccountLabel } from "@/lib/banking/banks";

type AddToChartListProperties = {
  rows: readonly ChartRow[];
  problems: Readonly<Record<string, string>>;
  from: TransactionsFrom;
  customDate: string;
  /** Why the custom date can't be used, or null. */
  dateProblem: string | null;
  error: string | null;
  disabled: boolean;
  onRows: (rows: ChartRow[]) => void;
  onFrom: (from: TransactionsFrom) => void;
  onCustomDate: (date: string) => void;
};

/**
 * *Add to chart of accounts* in the accounts panel (docs/parity/banks.md):
 * the bank's accounts not matched, ticked, each with its type and the name
 * it opens under, and from when their transactions come.
 */
export function AddToChartList({ rows, problems, from, customDate, dateProblem, error, disabled, onRows, onFrom, onCustomDate }: AddToChartListProperties) {
  const update = (accountId: string, patch: Partial<ChartRow>) => onRows(rows.map((row) => (row.account.accountId === accountId ? { ...row, ...patch } : row)));
  return (
    <section aria-label="Add to chart of accounts">
      <h3 className="text-base font-semibold text-[var(--color-text-global)]">Add to chart of accounts</h3>
      <p className="mb-5 mt-1 text-sm text-[var(--color-text-primary)]">Each account ticked opens in your chart of accounts and is chosen for Import to. Save starts importing.</p>
      <div className="mb-5 flex flex-wrap items-end gap-4">
        {/* A form's field, so its label shows (a toolbar's filter has none). */}
        <FieldFrame fieldIdentifier="add-to-chart-from" label="Get transactions from">
          <FilterSelect id="add-to-chart-from" label="Get transactions from" value={from} onChange={(value) => onFrom(value as TransactionsFrom)} className="w-64" disabled={disabled}>
            {transactionsFromChoices().map((choice) => (
              <option key={choice.value} value={choice.value}>
                {choice.label}
              </option>
            ))}
          </FilterSelect>
        </FieldFrame>
        {from === "custom" ? (
          <InputField label="Date" type="date" size="sm" value={customDate} onChange={(event) => onCustomDate(event.target.value)} error={dateProblem ?? undefined} disabled={disabled} className="w-44" />
        ) : null}
      </div>
      <ul className="divide-y divide-[var(--color-divider-tertiary)]">
        {rows.map((row) => {
          const label = bankAccountLabel(row.account);
          const kind = ledgerKind(row.account);
          const name = chartName(row);
          return (
            <li key={row.account.accountId} aria-label={label} className="py-4 first:pt-0 last:pb-0">
              <div className="mb-2 flex items-baseline justify-between gap-4">
                <Checkbox label={label} checked={row.ticked} disabled={disabled} onChange={(event) => update(row.account.accountId, { ticked: event.target.checked })} />
                <p className="shrink-0 text-xs text-[var(--color-icon-secondary)]">{`${accountType(kind.details.type)?.label ?? ""} · ${kind.details.detailType}`}</p>
              </div>
              {row.ticked ? (
                <InputField
                  label="Name"
                  size="sm"
                  value={row.typed}
                  disabled={disabled}
                  onChange={(event) => update(row.account.accountId, { typed: event.target.value })}
                  aria-label={`Name, ${label}`}
                  error={problems[row.account.accountId]}
                  hint={problems[row.account.accountId] ? undefined : name === "" ? undefined : shownPath(new Map([[name, row.typed.trim()]]), name)}
                />
              ) : null}
            </li>
          );
        })}
      </ul>
      {error ? (
        <p role="alert" className="mt-4 whitespace-pre-line text-sm text-[var(--color-negative)]">
          {error}
        </p>
      ) : null}
    </section>
  );
}
