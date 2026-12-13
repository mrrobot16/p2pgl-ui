"use client";

import { ChevronLeft, ChevronRight, Maximize, Pencil, Search, SquareArrowOutUpRight } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type ReactNode } from "react";

import type { AccountPanelMode } from "@/components/accounts/account-panel";
import { ChartRowView, HEADER_CELL, SortHeading, type NameBox } from "@/components/accounts/chart-table-parts";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import type { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { FilterSelect } from "@/components/ui/filter-select";
import { InputField } from "@/components/ui/input-field";
import { COLUMN_LINES, useColumnResize } from "@/components/ui/column-resize";
import { useToast } from "@/components/ui/toast/toast-context";
import { RetryButton } from "@/components/ui/retry-button";
import { CloseAccountDocument } from "@/graphql/generated/ledger/accounts";
import { useLeaveGuard } from "@/hooks/use-leave-guard";
import { ChartOfAccountsDocument } from "@/graphql/generated/ledger/chart-of-accounts";
import { inactiveRefusal, type LedgerAsk } from "@/lib/accounts/account-changes";
import { accountNames, shownName } from "@/lib/accounts/account-display";
import { savedMessage } from "@/lib/accounts/account-messages";
import { batchChanges, batchProblems, batchSavedMessage, type BatchDrafts } from "@/lib/accounts/batch-names";
import { ACCOUNT_TYPE_LABELS } from "@/lib/accounts/account-type-labels";
import { CHART_FILTERS, CHART_FILTER_GROUPS, filterRows, type ChartFilter } from "@/lib/accounts/chart-filter";
import { readLastAccount, rowsAbove } from "@/lib/accounts/last-account";
import { balancesByAccount, CHART_TYPES, chartRows, visibleRows, type ChartRow } from "@/lib/accounts/chart-rows";
import { chartSortValue, nextChartSort, readChartSort, type ChartSort, type ChartSortColumn } from "@/lib/accounts/chart-sort";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { replaceAddressQuery, useAddressQuery } from "@/lib/browser/address-query";
import { useCompanies } from "@/lib/companies/use-companies";
import { useAllows } from "@/lib/companies/use-key-holder";
import { sendLedgerRequests, useLedgerQuery } from "@/lib/gl-node/use-ledger-query";
import { choiceParameter, joinParameters, readChoice, textParameter } from "@/lib/navigation/list-address";
import { todayIsoDate } from "@/lib/reports/dates";
import { useCollapsedNames } from "@/lib/reports/use-collapsed-names";

// The panel opens on a click, so its code (the types, the form) waits for one (the performance skill).
const AccountPanel = dynamic(() => import("@/components/accounts/account-panel").then((loaded) => loaded.AccountPanel), { ssr: false });

const PATH = "/app/chart-of-accounts";
const COLUMN_COUNT = 7;
const SORT_HEADINGS: readonly { column: ChartSortColumn; label: string; alignRight?: boolean }[] = [
  { column: "name", label: "Name" },
  { column: "type", label: "Account type" },
  { column: "detail-type", label: "Detail type" },
  { column: "currency", label: "Currency" },
  { column: "balance", label: "Balance", alignRight: true },
  { column: "bank-balance", label: "Bank balance", alignRight: true }
];

function BodyMessage({ children, tone = "plain" }: { children: ReactNode; tone?: "plain" | "error" }) {
  return (
    <tr>
      <td colSpan={COLUMN_COUNT} className={`px-3 py-6 text-center text-sm ${tone === "error" ? "text-[var(--color-negative)]" : "text-[var(--color-text-primary)]"}`}>
        {children}
      </td>
    </tr>
  );
}

/** *Jump to Last*, then the page in a new tab, and full screen on and off (the old breadcrumb row's right side). */
function HeaderTools({ onJump, loading, editing }: { onJump: () => void; loading: boolean; editing: boolean }) {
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
      {/* Hidden while *Batch edit* is on (docs/parity/chart-of-accounts.md, *Batch edit*). */}
      {editing ? null : (
        <button
          type="button"
          onClick={onJump}
          disabled={loading}
          className="inline-flex h-[35px] items-center rounded-full bg-[var(--color-action-standard)] px-[21px] text-[15px] font-bold text-white hover:opacity-90 disabled:opacity-60"
        >
          Jump to Last
        </button>
      )}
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
 * The chart of accounts (docs/parity/chart-of-accounts.md): every open
 * account in type order, subaccounts under their parent, with its
 * currencies, for balance sheet accounts the balance as of today, and the
 * bank's own for those a bank imports to, from one request.
 */
export function ChartOfAccountsScreen() {
  const { active } = useCompanies();
  const allows = useAllows();
  const { toast } = useToast();
  const answer = useLedgerQuery(ChartOfAccountsDocument, { at: todayIsoDate(), withBanks: allows("connectedBanks") });
  // The search, the type and the sort in the address, so the chart comes back as it was left (docs/parity/app-shell.md).
  const address = useAddressQuery();
  const search = address.get("search") ?? "";
  const typeFilter = readChoice<ChartFilter>(address, "type", CHART_FILTERS, "");
  const sort = readChartSort(address.get("sort"));
  function show(changes: { search?: string; type?: ChartFilter; sort?: ChartSort | null }) {
    const next = { search, type: typeFilter, sort, ...changes };
    replaceAddressQuery(PATH, joinParameters(textParameter("search", next.search), choiceParameter("type", next.type, ""), textParameter("sort", chartSortValue(next.sort))));
  }
  const [panel, setPanel] = useState<AccountPanelMode | null>(null);
  // Each heading's right edge resizes its column; Name takes what's left.
  const columns = useColumnResize("chart-of-accounts", COLUMN_COUNT, 0);
  const collapsed = useCollapsedNames();
  // Jump to Last: the account it went to, its row lit for 2 seconds; each click counted, so the row is scrolled to once.
  const [jump, setJump] = useState<{ name: string; click: number } | null>(null);
  const scrolledFor = useRef(0);
  const canOpen = allows("openAccount");
  const canEdit = allows("updateAccount");
  // `new=account` (Home's *Add account*) opens the panel; closing it takes that out of the address.
  const askedPanel: AccountPanelMode | null = canOpen && address.get("new") === "account" ? { kind: "new" } : null;
  const shownPanel = panel ?? askedPanel;
  function closePanel() {
    setPanel(null);
    if (askedPanel) show({});
  }

  // *Batch edit* (docs/parity/chart-of-accounts.md): what's typed in each name box, null while it's off.
  const [batch, setBatch] = useState<BatchDrafts | null>(null);
  const [batchRefusals, setBatchRefusals] = useState<Record<string, string>>({});
  const [batchSaving, setBatchSaving] = useState(false);
  const names = accountNames(answer.data?.accounts ?? []);
  const typedChanges = batch ? batchChanges(batch, names) : [];
  useLeaveGuard(typedChanges.length > 0, "The names you typed won't be kept.");

  const rows = answer.data ? chartRows(answer.data, sort) : [];
  const shown = visibleRows(filterRows(rows, search, typeFilter), collapsed.names);
  const accountCount = shown.filter((row) => row.account !== null).length;

  const ask: LedgerAsk = async (operation, variables) => {
    if (!active) throw new Error("No company is open.");
    const [result] = await sendLedgerRequests(active, [{ operation, variables }], new AbortController().signal);
    return result;
  };
  const describe = (error: unknown) => connectionErrorMessage(error, active?.nodeUrl ?? "");

  /** *Jump to Last* (docs/parity/chart-of-accounts.md): clears what hides the row, then goes to it. */
  function jumpToLast() {
    const name = readLastAccount();
    if (name === null) {
      toast({ variant: "info", title: "No account to jump back to yet", description: "Open or edit an account first." });
      return;
    }
    const above = rowsAbove(rows, name);
    if (above === null) {
      toast({ variant: "info", title: "That account isn't in the chart anymore." });
      return;
    }
    const filtered = filterRows(rows, search, typeFilter);
    if (!filtered.some((row) => row.account !== null && row.name === name)) show({ search: "", type: "" });
    collapsed.expand(above.map((row) => row.key));
    setJump({ name, click: (jump?.click ?? scrolledFor.current) + 1 });
  }

  // Once the row shows (clearing the filters or opening its parents may take a render), scroll it to the middle and focus it.
  useEffect(() => {
    if (jump === null || jump.click === scrolledFor.current) return;
    const row = document.querySelector<HTMLElement>(`tr[data-account="${CSS.escape(jump.name)}"]`);
    if (row === null) return;
    scrolledFor.current = jump.click;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    row.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" });
    row.focus({ preventScroll: true });
  }, [jump, search, typeFilter, collapsed.names]);

  useEffect(() => {
    if (jump === null) return;
    const timer = window.setTimeout(() => setJump(null), 2000);
    return () => window.clearTimeout(timer);
  }, [jump]);

  /** *Make inactive* (docs/parity/chart-of-accounts.md, step 14): refused while it holds money or has open subaccounts, else asks first. */
  async function makeInactive(name: string) {
    const openNames = (answer.data?.accounts ?? []).filter((account) => account.closedOn === null).map((account) => account.name);
    const balances = answer.data ? balancesByAccount(answer.data.balanceSheet) : null;
    const refusal = inactiveRefusal(name, balances?.get(name) ?? [], openNames, names);
    if (refusal) {
      toast({ variant: "error", title: refusal });
      return;
    }
    const shortened = shownName(names, name);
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

  function closeBatch() {
    setBatch(null);
    setBatchRefusals({});
  }

  /** *Save*: every changed name checked first, nothing sent while one is refused; then one `updateAccount` each, in order. */
  async function saveBatch() {
    if (batch === null || batchSaving) return;
    const changes = batchChanges(batch, names);
    if (changes.length === 0) {
      closeBatch();
      return;
    }
    const refusals = batchProblems(changes, names, (answer.data?.accounts ?? []).map((account) => account.name));
    setBatchRefusals(refusals);
    if (Object.keys(refusals).length > 0) return;
    setBatchSaving(true);
    const { saveBatchNames } = await import("@/lib/accounts/batch-save");
    const result = await saveBatchNames(changes, ask, describe);
    setBatchSaving(false);
    if (result.error === null) {
      toast({ variant: "success", title: batchSavedMessage(result.saved.length) });
      closeBatch();
    } else {
      // The names saved stop counting as changes once the chart reads them again; the rest stay typed.
      toast({ variant: "error", title: batchSavedMessage(result.saved.length, changes.length), description: result.error });
    }
    if (result.saved.length > 0) answer.retry();
  }

  function nameBox(row: ChartRow): NameBox | null {
    if (batch === null || row.account === null) return null;
    return {
      value: batch[row.name] ?? row.label,
      problem: batchRefusals[row.name] ?? null,
      onChange: (value) => {
        setBatch({ ...batch, [row.name]: value });
        if (batchRefusals[row.name]) setBatchRefusals(Object.fromEntries(Object.entries(batchRefusals).filter(([name]) => name !== row.name)));
      },
      onSave: () => void saveBatch(),
      onCancel: closeBatch
    };
  }

  function rowActions(row: ChartRow): DropdownMenuItem[] {
    const account = row.account;
    if (!account) return [];
    const items: Array<DropdownMenuItem | false> = [
      canEdit && { label: "Edit", onSelect: () => setPanel({ kind: "edit", account }) },
      canOpen && { label: "Create subaccount", onSelect: () => setPanel({ kind: "new", parent: account.name }) },
      allows("closeAccount") && { label: "Make inactive", onSelect: () => void makeInactive(account.name) }
    ];
    return items.filter((item): item is DropdownMenuItem => item !== false);
  }

  return (
    <>
      <PageHeader
        section="Accounting"
        title="Chart of accounts"
        topRight={<HeaderTools onJump={jumpToLast} loading={answer.data === null} editing={batch !== null} />}
        actions={
          canOpen && batch === null ? (
            <Button variant="primary" onClick={() => setPanel({ kind: "new" })} disabled={answer.data === null}>
              New account
            </Button>
          ) : null
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative w-[246px] max-w-full">
          <InputField aria-label="Filter by name" placeholder="Filter by name" value={search} onChange={(event) => show({ search: event.target.value })} className="h-9 pl-10" />
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-icon-secondary)]" aria-hidden="true" />
        </div>
        <FilterSelect label="Filter by account type" value={typeFilter} onChange={(value) => show({ type: value as ChartFilter })} className="w-60">
          <option value="">All</option>
          {CHART_FILTER_GROUPS.map((group) => (
            <option key={group.value} value={group.value}>
              {group.label}
            </option>
          ))}
          <optgroup label="Account types">
            {CHART_TYPES.map((type) => (
              <option key={type} value={type}>
                {ACCOUNT_TYPE_LABELS[type]}
              </option>
            ))}
          </optgroup>
        </FilterSelect>
        {canEdit && batch === null ? (
          <button
            type="button"
            onClick={() => setBatch({})}
            disabled={answer.data === null}
            className="ml-auto flex items-center gap-1.5 text-sm font-medium text-[var(--color-text-primary)] hover:text-[var(--color-text-global)] disabled:opacity-60"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Batch edit
          </button>
        ) : null}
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
            <col style={columns.columnStyle(0, { width: "20.5%" })} />
            <col style={columns.columnStyle(1, { width: "20%" })} />
            <col style={columns.columnStyle(2, { width: "13%" })} />
            <col style={columns.columnStyle(3, { width: "9.5%" })} />
            <col style={columns.columnStyle(4, { width: "11%" })} />
            <col style={columns.columnStyle(5, { width: "12.5%" })} />
            <col style={columns.columnStyle(6, { width: "13.5%" })} />
          </colgroup>
          <thead className="text-left text-[var(--color-text-global)]">
            <tr className="border-b border-[var(--color-table-divider-strong)]">
              {SORT_HEADINGS.map((heading, index) => (
                <SortHeading key={heading.column} {...heading} sort={sort} onSort={(column) => show({ sort: nextChartSort(sort, column) })}>
                  {columns.handle(index, heading.label)}
                </SortHeading>
              ))}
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
                <ChartRowView
                  key={row.key}
                  row={row}
                  collapsed={collapsed.names.has(row.key)}
                  onToggle={() => collapsed.toggle(row.key)}
                  onSetType={canEdit ? () => row.account && setPanel({ kind: "edit", account: row.account }) : null}
                  actions={rowActions(row)}
                  lit={row.account !== null && row.name === jump?.name}
                  batch={batch === null ? null : { box: nameBox(row) }}
                />
              ))
            )}
          </tbody>
        </table>
      </div>

      {batch !== null ? (
        <div className="sticky bottom-0 mt-3 flex justify-end gap-2 border-t border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] py-3">
          <Button variant="secondary" onClick={closeBatch} disabled={batchSaving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void saveBatch()} disabled={batchSaving}>
            {batchSaving ? "Saving…" : "Save"}
          </Button>
        </div>
      ) : null}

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
          onSaved={(fullName, created, shown) => {
            closePanel();
            toast({ variant: "success", title: savedMessage(shown, created) });
            answer.retry();
          }}
        />
      ) : null}
    </>
  );
}
