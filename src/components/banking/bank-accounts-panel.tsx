"use client";

import { useState } from "react";

import { AddToChartList } from "@/components/banking/add-to-chart";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/input-field";
import { Select } from "@/components/ui/select";
import { SidePanel } from "@/components/ui/side-panel";
import { useToast } from "@/components/ui/toast/toast-context";
import type { LedgerAsk } from "@/lib/accounts/account-changes";
import { addToChart, chartProblems, chartRows, openingDay, type ChartAccount, type ChartRow, type TransactionsFrom } from "@/lib/banking/bank-to-chart";
import { bankName } from "@/lib/banking/bank-balance";
import { bankAccountKind, bankAccountLabel, draftsOf, mappingChanges, type ConnectedBank, type MappingDraft } from "@/lib/banking/banks";
import { accountTitle } from "@/lib/transactions/transaction-rows";
import { searchWords, type AccountNames } from "@/lib/accounts/account-display";

type BankAccountsPanelProperties = {
  bank: ConnectedBank;
  /** The ledger accounts a bank account may import to. */
  targets: readonly string[];
  /** The names the accounts show, as typed. */
  names: AccountNames;
  onClose: () => void;
  /** Sends the changes; resolves with null when all went through, else what to say. */
  onSave: (drafts: Record<string, MappingDraft>) => Promise<string | null>;
  /**
   * The *Import to* list's *+ Add new* (QuickBooks), for a key that may open
   * accounts: opens *New account* as a bank or credit card, with the name
   * typed in the list, and hands back the new account's name, to choose it
   * in that row.
   */
  onAddAccount?: (type: "bank" | "credit-card", name: string, choose: (fullName: string) => void) => void;
  /**
   * *Add to chart of accounts*, for a key that may open accounts: the
   * chart's accounts (closed ones too), how to ask gl-node, and what to do
   * once some are opened (the screen reloads its accounts).
   */
  chart?: { accounts: readonly ChartAccount[]; ask: LedgerAsk; describe: (error: unknown) => string; onOpened: () => void };
};

/** The list while it's open: its rows, from when, and what went wrong. */
type Adding = { rows: ChartRow[]; from: TransactionsFrom; customDate: string; tried: boolean; error: string | null };

/**
 * *<Bank> accounts* (docs/parity/banks.md): each of the bank's accounts,
 * the ledger account it imports to (*Not imported* until one is chosen)
 * and the first date imported. *Save* sends what changed. *Add to chart
 * of accounts* opens the accounts not matched in one go, then chooses them.
 */
export function BankAccountsPanel({ bank, targets, names, onClose, onSave, onAddAccount, chart }: BankAccountsPanelProperties) {
  const { toast } = useToast();
  const [drafts, setDrafts] = useState(() => draftsOf(bank));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState<Adding | null>(null);
  // Accounts just opened are chosen before the screen's list of accounts has them.
  const chosen = Object.values(drafts).map((draft) => draft.ledgerAccount);
  const options = [...new Set([...targets, ...chosen.filter((name) => name !== "")])].sort((first, second) => first.localeCompare(second)).map((name) => ({ value: name, label: accountTitle(name, names), keywords: searchWords(name) }));
  const unchanged = mappingChanges(bank, drafts).length === 0;
  const update = (accountId: string, patch: Partial<MappingDraft>) => setDrafts((current) => ({ ...current, [accountId]: { ...current[accountId], ...patch } }));
  const matched = new Set(bank.accounts.filter((account) => drafts[account.accountId].ledgerAccount !== "").map((account) => account.accountId));
  const taken = new Set(chart?.accounts.map((account) => account.name) ?? []);
  const problems = adding ? chartProblems(adding.rows, taken, names) : {};
  const day = adding ? openingDay(adding.from, adding.customDate) : null;
  const tickedCount = adding ? adding.rows.filter((row) => row.ticked).length : 0;

  async function add() {
    if (!adding || !chart) return;
    if (Object.keys(problems).length > 0 || day === null) {
      setAdding({ ...adding, tried: true });
      return;
    }
    setSaving(true);
    const result = await addToChart(adding.rows, day, chart.accounts, chart.ask, chart.describe);
    setSaving(false);
    const opened = Object.entries(result.opened);
    for (const [accountId, ledgerAccount] of opened) update(accountId, { ledgerAccount, importFrom: "" });
    if (opened.length > 0) chart.onOpened();
    const refusedLines = result.refused.map(({ row, message }) => `${row.account.name} wasn't: ${message}`);
    if (opened.length > 0) toast({ variant: "success", title: `${opened.length} ${opened.length === 1 ? "account" : "accounts"} added to your chart of accounts`, description: refusedLines.length > 0 ? refusedLines.join(" ") : undefined });
    // What was refused stays in the list, to try again; with nothing left, the panel is back.
    if (result.refused.length === 0) setAdding(null);
    else setAdding({ ...adding, rows: result.refused.map(({ row }) => row), tried: true, error: refusedLines.join("\n") });
  }

  async function save() {
    setSaving(true);
    setError(null);
    const refused = await onSave(drafts);
    setSaving(false);
    if (refused === null) onClose();
    else setError(refused);
  }

  return (
    <SidePanel
      open
      onClose={onClose}
      title={`${bankName(bank)} accounts`}
      footer={
        adding ? (
          <>
            <Button variant="secondary" onClick={() => setAdding(null)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => void add()} disabled={saving || tickedCount === 0}>
              {`Add ${tickedCount} ${tickedCount === 1 ? "account" : "accounts"}`}
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => void save()} disabled={saving || unchanged}>
              {saving ? "Saving..." : "Save"}
            </Button>
          </>
        )
      }
    >
      {adding ? (
        <AddToChartList
          rows={adding.rows}
          problems={problems}
          from={adding.from}
          customDate={adding.customDate}
          dateProblem={adding.tried && day === null ? "Enter a date." : null}
          error={adding.error}
          disabled={saving}
          onRows={(rows) => setAdding({ ...adding, rows, error: null })}
          onFrom={(from) => setAdding({ ...adding, from })}
          onCustomDate={(customDate) => setAdding({ ...adding, customDate })}
        />
      ) : (
        <>
          {chart && matched.size < bank.accounts.length ? (
            <Button
              variant="secondary"
              size="sm"
              className="mb-5"
              onClick={() => setAdding({ rows: chartRows(bank.accounts, matched, taken), from: "this_year", customDate: "", tried: false, error: null })}
            >
              Add to chart of accounts
            </Button>
          ) : null}
          <ul className="divide-y divide-[var(--color-divider-tertiary)]">
            {bank.accounts.map((account) => {
              const label = bankAccountLabel(account);
              const draft = drafts[account.accountId];
              const importing = draft.ledgerAccount !== "";
              return (
                <li key={account.accountId} aria-label={label} className="py-5 first:pt-0 last:pb-0">
                  <div className="mb-3 flex items-baseline justify-between gap-4">
                    <p className="text-sm font-semibold text-[var(--color-text-global)]">{label}</p>
                    <p className="shrink-0 text-xs text-[var(--color-icon-secondary)]">{bankAccountKind(account)}</p>
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_11rem] items-start gap-4">
                    <Select
                      label="Import to"
                      value={draft.ledgerAccount}
                      // Cleared, it's Not imported, as Stop importing makes it.
                      onChange={(ledgerAccount) => update(account.accountId, ledgerAccount === "" ? { ledgerAccount, importFrom: "" } : { ledgerAccount })}
                      options={options}
                      placeholder="Not imported"
                      size="sm"
                      allowCustomValue={false}
                      clearable
                      inputAttributes={{ "aria-label": `Import to, ${label}` }}
                      onAddNew={onAddAccount ? (name) => onAddAccount(account.type === "credit" ? "credit-card" : "bank", name, (ledgerAccount) => update(account.accountId, { ledgerAccount })) : undefined}
                      addNewLabel="+ Add new"
                    />
                    <InputField
                      label="Import from"
                      type="date"
                      size="sm"
                      value={draft.importFrom}
                      disabled={!importing}
                      onChange={(event) => update(account.accountId, { importFrom: event.target.value })}
                      aria-label={`Import from, ${label}`}
                      hint={importing ? "Empty: from when the account was opened" : undefined}
                    />
                  </div>
                  {importing ? (
                    <button type="button" onClick={() => update(account.accountId, { ledgerAccount: "", importFrom: "" })} className="mt-2 text-sm font-medium text-[var(--color-link-text)] hover:underline">
                      Stop importing
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
          {error ? (
            <p role="alert" className="mt-4 text-sm text-[var(--color-negative)]">
              {error}
            </p>
          ) : null}
        </>
      )}
    </SidePanel>
  );
}
