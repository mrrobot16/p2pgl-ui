import { ChevronDown, ChevronRight, ChevronsUpDown, ChevronUp } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { RememberedLink } from "@/components/layout/remembered-link";
import { Badge } from "@/components/ui/badge";
import { InputField } from "@/components/ui/input-field";
import { DropdownMenu, type DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { ACCOUNT_TYPE_LABELS } from "@/lib/accounts/account-type-labels";
import { onBalanceSheet, type ChartRow } from "@/lib/accounts/chart-rows";
import { rememberLastAccount } from "@/lib/accounts/last-account";
import { currenciesShown, type ChartSort, type ChartSortColumn } from "@/lib/accounts/chart-sort";
import { formatAmount } from "@/lib/money/format-amount";

const CELL = "border-l border-[var(--color-table-divider)] px-[10px] py-0 align-middle text-sm leading-[21px] first:border-l-0";
const LINK = "whitespace-nowrap text-sm font-medium text-[var(--color-link-text)] hover:underline";

export const HEADER_CELL = "relative h-12 overflow-hidden text-ellipsis whitespace-nowrap border-l border-[var(--color-table-divider)] px-[10px] py-0 text-[15px] font-semibold first:border-l-0";

type SortHeadingProperties = {
  column: ChartSortColumn;
  label: string;
  sort: ChartSort | null;
  onSort: (column: ChartSortColumn) => void;
  alignRight?: boolean;
  /** The column's resize handle. */
  children: ReactNode;
};

/** A heading that sorts its column: up, down, then back to type order. */
export function SortHeading({ column, label, sort, onSort, alignRight = false, children }: SortHeadingProperties) {
  const sorted = sort?.column === column ? sort : null;
  const Arrow = sorted === null ? ChevronsUpDown : sorted.down ? ChevronDown : ChevronUp;
  return (
    <th className={HEADER_CELL} aria-sort={sorted === null ? undefined : sorted.down ? "descending" : "ascending"}>
      <button type="button" onClick={() => onSort(column)} title={`Sort by ${label.toLowerCase()}`} className={`flex h-full w-full items-center gap-1 ${alignRight ? "justify-end" : ""}`}>
        <span className="truncate">{label}</span>
        <Arrow className={`h-3.5 w-3.5 shrink-0 ${sorted ? "" : "text-[var(--color-icon-secondary)]"}`} aria-hidden="true" />
      </button>
      {children}
    </th>
  );
}

/** The row's balance: one line per currency; a zero in the accounts' one currency, else `0.00`; nothing when the chart shows none. */
function Balance({ row }: { row: ChartRow }) {
  if (row.balance === null) return null;
  if (row.balance.length === 0) return <>{row.zeroCurrency ? formatAmount({ number: "0", currency: row.zeroCurrency }) : "0.00"}</>;
  return (
    <>
      {row.balance.map((amount) => (
        <span key={amount.currency} className="block whitespace-nowrap">
          {formatAmount(amount)}
        </span>
      ))}
    </>
  );
}

/** The account's type with its tag; *Set type* for one with none, for a key that can edit it. */
function AccountTypeCell({ row, onSetType }: { row: ChartRow; onSetType: (() => void) | null }) {
  if (row.account === null) return null;
  return (
    <span className="flex items-center justify-between gap-2">
      {row.ownType ? (
        <span className="truncate" title={ACCOUNT_TYPE_LABELS[row.ownType]}>
          {ACCOUNT_TYPE_LABELS[row.ownType]}
        </span>
      ) : onSetType ? (
        <button type="button" onClick={onSetType} aria-label={`Set type, ${row.label}`} className={LINK}>
          Set type
        </button>
      ) : (
        <span />
      )}
      {onBalanceSheet(row.name) ? (
        <Badge variant="success" size="sm" title="Balance sheet account">
          BAL
        </Badge>
      ) : (
        <Badge variant="info" size="sm" title="Profit and loss account">
          P&amp;L
        </Badge>
      )}
    </span>
  );
}

/** *Batch edit*'s box for an account's name: what's typed, what's wrong with it, and its keys (Enter saves, Escape cancels). */
export type NameBox = { value: string; problem: string | null; onChange: (value: string) => void; onSave: () => void; onCancel: () => void };

type ChartRowViewProperties = {
  row: ChartRow;
  collapsed: boolean;
  onToggle: () => void;
  /** Null for a key that can't edit accounts. */
  onSetType: (() => void) | null;
  actions: DropdownMenuItem[];
  /** Lit for a moment after *Jump to Last* (the old app's 2 seconds). */
  lit: boolean;
  /** While *Batch edit* is on: the account's name box (null for a heading); its links and menu are hidden. Null when it's off. */
  batch: { box: NameBox | null } | null;
};

function NameBoxField({ box, label }: { box: NameBox; label: string }) {
  return (
    <InputField
      size="sm"
      aria-label={`Name, ${label}`}
      value={box.value}
      error={box.problem ?? undefined}
      onChange={(event) => box.onChange(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          box.onSave();
        } else if (event.key === "Escape") {
          event.preventDefault();
          box.onCancel();
        }
      }}
      className="w-full"
    />
  );
}

export function ChartRowView({ row, collapsed, onToggle, onSetType, actions, lit, batch }: ChartRowViewProperties) {
  const { account } = row;
  const remember = () => rememberLastAccount(row.name);
  const box = batch?.box ?? null;
  return (
    // An account's row is found by its name and takes the focus after Jump to Last.
    <tr
      data-account={account ? row.name : undefined}
      tabIndex={account ? -1 : undefined}
      className={`${box?.problem ? "" : "h-12"} border-t border-[var(--color-table-divider)] outline-none transition-colors duration-300 hover:bg-[var(--color-table-row-hover)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-action-standard)] motion-reduce:transition-none ${lit ? "bg-[var(--color-action-passive-subtle-hover)]" : ""}`}
    >
      <td className={CELL}>
        <div className="flex items-center gap-1.5" style={{ paddingLeft: `${row.depth * 1.25}rem` }}>
          {row.hasChildren ? (
            <button type="button" onClick={onToggle} aria-expanded={!collapsed} aria-label={`${collapsed ? "Expand" : "Collapse"} ${row.label}`} className="text-[var(--color-icon-secondary)]">
              {collapsed ? <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />}
            </button>
          ) : null}
          {/* Hovering shows the Beancount name the books keep (docs/parity/chart-of-accounts.md, *Names shown*). */}
          {box ? (
            <div className="min-w-0 flex-1 py-1.5">
              <NameBoxField box={box} label={row.label} />
            </div>
          ) : (
            <span title={row.name} className="text-[var(--color-text-global)]">
              {row.label}
            </span>
          )}
        </div>
      </td>
      <td className={`${CELL} text-[var(--color-text-primary)]`}>
        <AccountTypeCell row={row} onSetType={batch ? null : onSetType} />
      </td>
      <td title={row.detailType ?? undefined} className={`${CELL} truncate text-[var(--color-text-primary)]`}>
        {row.detailType ?? ""}
      </td>
      <td className={`${CELL} text-[var(--color-text-primary)]`}>{currenciesShown(row) ?? ""}</td>
      <td className={`${CELL} text-right tabular-nums text-[var(--color-text-global)]`}>
        <Balance row={row} />
      </td>
      <td className={`${CELL} text-right tabular-nums text-[var(--color-text-global)]`}>
        {row.bankBalances.map((balance) => (
          <span key={balance.accountId} title={balance.readText ?? undefined} className="block whitespace-nowrap">
            {formatAmount(balance.amount)}
          </span>
        ))}
      </td>
      <td className={`${CELL} text-right`}>
        <span className="flex items-center justify-end gap-2">
          {/* QuickBooks: View register for balance sheet accounts; Run report (P&L Detail, for the Profit and Loss's default period) for income and expenses. */}
          {account === null || batch ? null : onBalanceSheet(row.name) ? (
            <RememberedLink href={`/app/register?account=${encodeURIComponent(row.name)}`} aria-label={`View register, ${row.label}`} onClick={remember} className={LINK}>
              View register
            </RememberedLink>
          ) : (
            <Link href={`/app/reports/pl-detail?account=${encodeURIComponent(row.name)}`} aria-label={`Run report, ${row.label}`} onClick={remember} className={LINK}>
              Run report
            </Link>
          )}
          {account && !batch && actions.length > 0 ? (
            <DropdownMenu
              align="right"
              items={actions}
              trigger={(attributes) => (
                <button type="button" {...attributes} aria-label={`Actions, ${row.label}`} className="rounded p-1 text-[var(--color-icon-secondary)] hover:bg-[var(--color-action-passive-subtle-hover)] hover:text-[var(--color-text-global)]">
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            />
          ) : null}
        </span>
      </td>
    </tr>
  );
}
