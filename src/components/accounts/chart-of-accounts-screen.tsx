"use client";

import { ChevronDown, ChevronLeft, ChevronRight, Maximize, Search, SquareArrowOutUpRight } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState, type ReactNode } from "react";

import type { AccountPanelMode } from "@/components/accounts/account-panel";
import { PageHeader } from "@/components/layout/page-header";
import { RememberedLink } from "@/components/layout/remembered-link";
import { Button } from "@/components/ui/button";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { DropdownMenu, type DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { FilterSelect } from "@/components/ui/filter-select";
import { InputField } from "@/components/ui/input-field";
import { COLUMN_LINES, useColumnResize } from "@/components/ui/column-resize";
import { useToast } from "@/components/ui/toast/toast-context";
import { RetryButton } from "@/components/ui/retry-button";
import { CloseAccountDocument } from "@/graphql/generated/ledger/accounts";
import { ChartOfAccountsDocument } from "@/graphql/generated/ledger/chart-of-accounts";
import { inactiveRefusal, type LedgerAsk } from "@/lib/accounts/account-changes";
import { savedMessage, shortName } from "@/lib/accounts/account-messages";
import { accountDetails } from "@/lib/accounts/account-details";
import { ACCOUNT_TYPES, ACCOUNT_TYPE_GROUPS, accountType, type AccountTypeKey } from "@/lib/accounts/account-types";
import { balancesByAccount, chartRows, filterRows, visibleRows, type ChartRow } from "@/lib/accounts/chart-rows";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { replaceAddressQuery, useAddressQuery } from "@/lib/browser/address-query";
import { useCompanies } from "@/lib/companies/use-companies";
import { useAllows } from "@/lib/companies/use-key-holder";
import { sendLedgerRequests, useLedgerQuery } from "@/lib/gl-node/use-ledger-query";
import { negateAmounts } from "@/lib/money/amounts";
import { choiceParameter, joinParameters, readChoice, textParameter } from "@/lib/navigation/list-address";
import { formatAmount } from "@/lib/money/format-amount";
import { todayIsoDate } from "@/lib/reports/dates";
import { useCollapsedNames } from "@/lib/reports/use-collapsed-names";

// The panel opens on a click, so its code (the types, the form) waits for one (the performance skill).
const AccountPanel = dynamic(() => import("@/components/accounts/account-panel").then((loaded) => loaded.AccountPanel), { ssr: false });

const PATH = "/app/chart-of-accounts";
const TYPE_KEYS: readonly AccountTypeKey[] = ACCOUNT_TYPES.map((type) => type.key);
const COLUMN_COUNT = 7;
const HEADER_CELL = "relative h-12 overflow-hidden text-ellipsis whitespace-nowrap border-l border-[var(--color-table-divider)] px-[10px] py-0 text-[15px] font-semibold first:border-l-0";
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

function ChartRowView({ row, collapsed, onToggle, actions }: { row: ChartRow; collapsed: boolean; onToggle: () => void; actions: DropdownMenuItem[] }) {
  const { account } = row;
  const details = accountDetails(account?.metadata);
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
      <td className={`${CELL} truncate text-[var(--color-text-primary)]`}>{accountType(details.type)?.label ?? ""}</td>
      <td className={`${CELL} truncate text-[var(--color-text-primary)]`}>{details.detailType ?? ""}</td>
      <td className={`${CELL} text-[var(--color-text-primary)]`}>{account ? account.currencies.join(", ") || "Any" : ""}</td>
      <td className={`${CELL} text-right tabular-nums text-[var(--color-text-global)]`}>
        <Balance row={row} />
      </td>
      <td className={`${CELL} text-right text-[var(--color-text-disabled)]`}>{account ? "--" : ""}</td>
      <td className={`${CELL} text-right`}>
        <span className="flex items-center justify-end gap-2">
          {/* QuickBooks: View register for balance sheet accounts; Run report (P&L Detail, for the Profit and Loss's default period) for income and expenses. */}
          {account && ["Assets", "Liabilities", "Equity"].includes(row.name.split(":")[0]) ? (
            <RememberedLink href={`/app/register?account=${encodeURIComponent(row.name)}`} aria-label={`View register, ${row.label}`} className="whitespace-nowrap text-sm font-medium text-[var(--color-link-text)] hover:underline">
              View register
            </RememberedLink>
          ) : null}
          {account && ["Income", "Expenses"].includes(row.name.split(":")[0]) ? (
            <Link href={`/app/reports/pl-detail?account=${encodeURIComponent(row.name)}`} aria-label={`Run report, ${row.label}`} className="whitespace-nowrap text-sm font-medium text-[var(--color-link-text)] hover:underline">
              Run report
            </Link>
          ) : null}
          {account && actions.length > 0 ? (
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
  const allows = useAllows();
  const { toast } = useToast();
  const answer = useLedgerQuery(ChartOfAccountsDocument, { at: todayIsoDate() });
  // The search and the type in the address, so the chart comes back as it was left (docs/parity/app-shell.md).
  const address = useAddressQuery();
  const filter = address.get("search") ?? "";
  const typeFilter = readChoice<AccountTypeKey | "">(address, "type", TYPE_KEYS, "");
  const showFilters = (search: string, type: AccountTypeKey | "") => replaceAddressQuery(PATH, joinParameters(textParameter("search", search), choiceParameter("type", type, "")));
  const [panel, setPanel] = useState<AccountPanelMode | null>(null);
  // Each heading's right edge resizes its column; Name takes what's left.
  const columns = useColumnResize("chart-of-accounts", 7, 0);
  const collapsed = useCollapsedNames();
  const canOpen = allows("openAccount");
  // `new=account` (Home's *Add account*) opens the panel; closing it takes that out of the address.
  const askedPanel: AccountPanelMode | null = canOpen && address.get("new") === "account" ? { kind: "new" } : null;
  const shownPanel = panel ?? askedPanel;
  function closePanel() {
    setPanel(null);
    if (askedPanel) showFilters(filter, typeFilter);
  }

  const balances = answer.data ? balancesByAccount(answer.data.balanceSheet) : new Map();
  const rows = answer.data ? chartRows(answer.data.accounts, balances, answer.data.balanceSheet.exact) : [];
  const shown = visibleRows(filterRows(rows, filter, typeFilter === "" ? null : typeFilter), collapsed.names);
  const accountCount = shown.filter((row) => row.account !== null).length;

  const ask: LedgerAsk = async (operation, variables) => {
    if (!active) throw new Error("No company is open.");
    const [result] = await sendLedgerRequests(active, [{ operation, variables }], new AbortController().signal);
    return result;
  };
  const describe = (error: unknown) => connectionErrorMessage(error, active?.nodeUrl ?? "");

  /** *Make inactive* (docs/parity/chart-of-accounts.md, step 14): refused while it holds money or has open subaccounts, else asks first. */
  async function makeInactive(name: string) {
    const openNames = (answer.data?.accounts ?? []).filter((account) => account.closedOn === null).map((account) => account.name);
    const refusal = inactiveRefusal(name, balances.get(name) ?? [], openNames);
    if (refusal) {
      toast({ variant: "error", title: refusal });
      return;
    }
    const shortened = shortName(name);
    const confirmed = await requestConfirmation({ title: `Make ${shortened} inactive?`, message: "It closes today and leaves the chart. Its entries stay in the books.", confirmLabel: "Make inactive" });
    if (!confirmed) return;
    try {
      await ask(CloseAccountDocument.toString(), { name, date: todayIsoDate() });
      toast({ variant: "success", title: `${shortened} is inactive` });
      answer.retry();
    } catch (error) {
      toast({ variant: "error", title: describe(error) });
    }
  }

  function rowActions(row: ChartRow): DropdownMenuItem[] {
    const account = row.account;
    if (!account) return [];
    const details = accountDetails(account.metadata);
    const items: Array<DropdownMenuItem | false> = [
      allows("updateAccount") && { label: "Edit", onSelect: () => setPanel({ kind: "edit", account }) },
      canOpen && { label: "Create subaccount", onSelect: () => setPanel({ kind: "new", parent: account.name, type: details.type, detailType: details.detailType }) },
      allows("closeAccount") && { label: "Make inactive", onSelect: () => void makeInactive(account.name) }
    ];
    return items.filter((item): item is DropdownMenuItem => item !== false);
  }

  return (
    <>
      <PageHeader
        section="Accounting"
        title="Chart of accounts"
        topRight={<HeaderTools />}
        actions={
          canOpen ? (
            <Button variant="primary" onClick={() => setPanel({ kind: "new" })} disabled={answer.data === null}>
              New account
            </Button>
          ) : null
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative w-[246px] max-w-full">
          <InputField aria-label="Filter by name" placeholder="Filter by name" value={filter} onChange={(event) => showFilters(event.target.value, typeFilter)} className="h-9 pl-10" />
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-icon-secondary)]" aria-hidden="true" />
        </div>
        <FilterSelect label="Filter by account type" value={typeFilter} onChange={(value) => showFilters(filter, value as AccountTypeKey | "")} className="w-60">
          <option value="">All</option>
          {ACCOUNT_TYPE_GROUPS.flatMap((group) => group.types).map((type) => (
            <option key={type.key} value={type.key}>
              {type.label}
            </option>
          ))}
        </FilterSelect>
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
        <table style={columns.tableStyle} className={`${COLUMN_LINES} w-full min-w-[1000px] table-fixed border-collapse text-sm`}>
          <colgroup>
            {/* Every key gets the Action column: View register needs no write key. */}
            <col style={columns.columnStyle(0, { width: "23%" })} />
            <col style={columns.columnStyle(1, { width: "15%" })} />
            <col style={columns.columnStyle(2, { width: "14%" })} />
            <col style={columns.columnStyle(3, { width: "9%" })} />
            <col style={columns.columnStyle(4, { width: "13%" })} />
            <col style={columns.columnStyle(5, { width: "12%" })} />
            <col style={columns.columnStyle(6, { width: "14%" })} />
          </colgroup>
          <thead className="text-left text-[var(--color-text-global)]">
            <tr className="border-b border-[var(--color-table-divider-strong)]">
              <th className={HEADER_CELL}>
                Name
                {columns.handle(0, "Name")}
              </th>
              <th className={HEADER_CELL}>
                Account type
                {columns.handle(1, "Account type")}
              </th>
              <th className={HEADER_CELL}>
                Detail type
                {columns.handle(2, "Detail type")}
              </th>
              <th className={HEADER_CELL}>
                Currency
                {columns.handle(3, "Currency")}
              </th>
              <th className={`${HEADER_CELL} text-right`}>
                Balance
                {columns.handle(4, "Balance")}
              </th>
              <th className={`${HEADER_CELL} truncate text-right`}>
                Bank balance
                {columns.handle(5, "Bank balance")}
              </th>
              <th className={`${HEADER_CELL} text-right`}>
                Action
                {columns.handle(6, "Action")}
              </th>
            </tr>
          </thead>
          <tbody>
            {answer.error !== null ? (
              <BodyMessage tone="error">
                <span role="alert" className="flex flex-col items-center gap-3">
                  {connectionErrorMessage(answer.error, active?.nodeUrl ?? "")}
                  <RetryButton error={answer.error} onRetry={answer.retry} />
                </span>
              </BodyMessage>
            ) : answer.data === null ? (
              <BodyMessage>
                <span role="status">Loading…</span>
              </BodyMessage>
            ) : (
              shown.map((row) => (
                <ChartRowView key={row.name} row={row} collapsed={collapsed.names.has(row.name)} onToggle={() => collapsed.toggle(row.name)} actions={rowActions(row)} />
              ))
            )}
          </tbody>
        </table>
      </div>

      {shownPanel && answer.data ? (
        <AccountPanel
          key={JSON.stringify(shownPanel.kind === "edit" ? shownPanel.account.name : shownPanel)}
          mode={shownPanel}
          accounts={answer.data.accounts}
          ask={ask}
          describe={describe}
          onClose={() => {
            closePanel();
            answer.retry();
          }}
          onSaved={(fullName, created) => {
            closePanel();
            toast({ variant: "success", title: savedMessage(fullName, created) });
            answer.retry();
          }}
        />
      ) : null}
    </>
  );
}
