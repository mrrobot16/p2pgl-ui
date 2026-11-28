"use client";

import { ChevronDown, ChevronLeft, ChevronRight, Maximize, Search, SquareArrowOutUpRight } from "lucide-react";
import { useState, type ReactNode } from "react";

import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/input-field";
import { useToast } from "@/components/ui/toast/toast-context";
import { ChartOfAccountsDocument } from "@/graphql/generated/ledger";
import { balancesByAccount, chartRows, filterRows, visibleRows, type ChartRow } from "@/lib/accounts/chart-rows";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { useLedgerQuery } from "@/lib/gl-node/use-ledger-query";
import { negateAmounts } from "@/lib/money/amounts";
import { formatAmount } from "@/lib/money/format-amount";
import { todayIsoDate } from "@/lib/reports/dates";
import { useCollapsedNames } from "@/lib/reports/use-collapsed-names";

const COLUMN_COUNT = 6;
const HEADER_CELL = "h-12 border-l border-[var(--color-table-divider)] px-[10px] py-0 text-[15px] font-semibold first:border-l-0";
const CELL = "border-l border-[var(--color-table-divider)] px-[10px] py-0 align-middle text-sm leading-[21px] first:border-l-0";
// Liabilities and Equity are stored negative and shown positive, as on the reports.
const SHOWN_NEGATED_ROOTS: readonly string[] = ["Liabilities", "Equity"];

/** The row's balance as shown: one line per currency; a zero in the accounts' one currency, else `0.00`; nothing when the chart shows none. */
function Balance({ row }: { row: ChartRow }) {
  if (row.balance === null) return null;
  if (row.balance.length === 0) return <>{row.zeroCurrency ? formatAmount({ number: "0", currency: row.zeroCurrency }) : "0.00"}</>;
  const shown = SHOWN_NEGATED_ROOTS.includes(row.name.split(":")[0]) ? negateAmounts(row.balance) : row.balance;
  return (
    <>
      {shown.map((amount) => (
        <span key={amount.currency} className="block whitespace-nowrap">
          {formatAmount(amount)}
        </span>
      ))}
    </>
  );
}

function ChartRowView({ row, collapsed, onToggle }: { row: ChartRow; collapsed: boolean; onToggle: () => void }) {
  const { account } = row;
  return (
    <tr className="h-12 border-t border-[var(--color-table-divider)] hover:bg-[var(--color-table-row-hover)]">
      <td className={CELL}>
        <div className="flex items-center gap-1.5" style={{ paddingLeft: `${row.depth * 1.25}rem` }}>
          {row.hasChildren ? (
            <button type="button" onClick={onToggle} aria-expanded={!collapsed} aria-label={`${collapsed ? "Expand" : "Collapse"} ${row.label}`} className="text-[var(--color-icon-secondary)]">
              {collapsed ? <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />}
            </button>
          ) : null}
          <span className={`text-[var(--color-text-global)] ${row.depth === 0 ? "font-semibold" : ""}`}>{row.label}</span>
        </div>
      </td>
      {/* Account type and detail type wait for account categories (docs/parity/chart-of-accounts.md). */}
      <td className={CELL} />
      <td className={CELL} />
      <td className={`${CELL} text-[var(--color-text-primary)]`}>{account ? account.currencies.join(", ") || "Any" : ""}</td>
      <td className={`${CELL} text-right tabular-nums text-[var(--color-text-global)]`}>
        <Balance row={row} />
      </td>
      <td className={`${CELL} text-right text-[var(--color-text-disabled)]`}>{account ? "--" : ""}</td>
    </tr>
  );
}

function BodyMessage({ children, tone = "plain" }: { children: ReactNode; tone?: "plain" | "error" }) {
  return (
    <tr>
      <td colSpan={COLUMN_COUNT} className={`px-3 py-6 text-center text-sm ${tone === "error" ? "text-[var(--color-negative)]" : "text-[var(--color-text-primary)]"}`}>
        {children}
      </td>
    </tr>
  );
}

/** Opens the page in a new tab, and full screen on and off (the old breadcrumb row's right side). */
function HeaderTools() {
  const { toast } = useToast();
  async function toggleFullScreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      toast({ variant: "info", title: "Full screen isn't available in this browser" });
    }
  }
  return (
    <div className="flex items-center gap-[15px] text-[var(--color-icon-secondary)]">
      <button type="button" aria-label="Open in a new window" title="Open in a new window" onClick={() => window.open(window.location.href, "_blank")} className="hover:text-[var(--color-text-global)]">
        <SquareArrowOutUpRight className="h-4 w-4" aria-hidden="true" />
      </button>
      <button type="button" aria-label="Toggle full screen" title="Full screen" onClick={toggleFullScreen} className="hover:text-[var(--color-text-global)]">
        <Maximize className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

/**
 * The chart of accounts, read-only (docs/parity/chart-of-accounts.md):
 * every open account nested by name under its root, its currencies, and
 * for balance sheet accounts the balance as of today, from one request.
 */
export function ChartOfAccountsScreen() {
  const { active } = useCompanies();
  const answer = useLedgerQuery(ChartOfAccountsDocument, { at: todayIsoDate() });
  const [filter, setFilter] = useState("");
  const collapsed = useCollapsedNames();

  const rows = answer.data ? chartRows(answer.data.accounts, balancesByAccount(answer.data.balanceSheet), answer.data.balanceSheet.exact) : [];
  const shown = visibleRows(filterRows(rows, filter), collapsed.names);
  const accountCount = shown.filter((row) => row.account !== null).length;

  return (
    <>
      <PageHeader section="Accounting" title="Chart of accounts" topRight={<HeaderTools />} />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative w-[246px] max-w-full">
          <InputField aria-label="Filter by name" placeholder="Filter by name" value={filter} onChange={(event) => setFilter(event.target.value)} className="h-9 pl-10" />
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-icon-secondary)]" aria-hidden="true" />
        </div>
      </div>
      {/* The whole chart is one page, as in the old app. */}
      <div className="mb-3 flex items-center justify-end gap-5 text-[15px] text-[var(--color-text-primary)]">
        <span className="flex items-center gap-1 text-[var(--color-text-disabled)]">
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          Previous
        </span>
        <span className="text-[var(--color-text-global)]">{accountCount === 0 ? "0" : `1 - ${accountCount}`}</span>
        <span className="flex items-center gap-1 text-[var(--color-text-disabled)]">
          Next
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[1000px] table-fixed border-collapse text-sm">
          <colgroup>
            <col style={{ width: "30%" }} />
            <col style={{ width: "17%" }} />
            <col style={{ width: "15%" }} />
            <col style={{ width: "10%" }} />
            <col style={{ width: "15%" }} />
            <col style={{ width: "13%" }} />
          </colgroup>
          <thead className="text-left text-[var(--color-text-global)]">
            <tr className="border-b border-[var(--color-table-divider-strong)]">
              <th className={HEADER_CELL}>Name</th>
              <th className={HEADER_CELL}>Account type</th>
              <th className={HEADER_CELL}>Detail type</th>
              <th className={HEADER_CELL}>Currency</th>
              <th className={`${HEADER_CELL} text-right`}>Balance</th>
              <th className={`${HEADER_CELL} truncate text-right`}>Bank balance</th>
            </tr>
          </thead>
          <tbody>
            {answer.error !== null ? (
              <BodyMessage tone="error">
                <span role="alert" className="flex flex-col items-center gap-3">
                  {connectionErrorMessage(answer.error, active?.nodeUrl ?? "")}
                  <Button size="sm" onClick={answer.retry}>
                    Try again
                  </Button>
                </span>
              </BodyMessage>
            ) : answer.data === null ? (
              <BodyMessage>
                <span role="status">Loading…</span>
              </BodyMessage>
            ) : (
              shown.map((row) => <ChartRowView key={row.name} row={row} collapsed={collapsed.names.has(row.name)} onToggle={() => collapsed.toggle(row.name)} />)
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
