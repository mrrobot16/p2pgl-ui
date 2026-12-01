"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/input-field";
import { Select } from "@/components/ui/select";
import { SidePanel } from "@/components/ui/side-panel";
import { bankAccountKind, bankAccountLabel, bankName, draftsOf, mappingChanges, type ConnectedBank, type MappingDraft } from "@/lib/banking/banks";
import { accountTitle } from "@/lib/transactions/transaction-rows";

type BankAccountsPanelProperties = {
  bank: ConnectedBank;
  /** The ledger accounts a bank account may import to. */
  targets: readonly string[];
  onClose: () => void;
  /** Sends the changes; resolves with null when all went through, else what to say. */
  onSave: (drafts: Record<string, MappingDraft>) => Promise<string | null>;
  /**
   * The *Import to* list's *+ Add new* (QuickBooks), for a key that may open
   * accounts: opens *New account* as a bank or credit card, and hands back
   * the new account's name, to choose it in that row.
   */
  onAddAccount?: (type: "bank" | "credit-card", choose: (fullName: string) => void) => void;
};

/**
 * *<Bank> accounts* (docs/parity/banks.md): each of the bank's accounts,
 * the ledger account it imports to (*Not imported* until one is chosen)
 * and the first date imported. *Save* sends what changed.
 */
export function BankAccountsPanel({ bank, targets, onClose, onSave, onAddAccount }: BankAccountsPanelProperties) {
  const [drafts, setDrafts] = useState(() => draftsOf(bank));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const options = targets.map((name) => ({ value: name, label: accountTitle(name) }));
  const unchanged = mappingChanges(bank, drafts).length === 0;
  const update = (accountId: string, patch: Partial<MappingDraft>) => setDrafts((current) => ({ ...current, [accountId]: { ...current[accountId], ...patch } }));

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
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void save()} disabled={saving || unchanged}>
            {saving ? "Saving..." : "Save"}
          </Button>
        </>
      }
    >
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
                  onChange={(ledgerAccount) => update(account.accountId, { ledgerAccount })}
                  options={options}
                  placeholder="Not imported"
                  size="sm"
                  allowCustomValue={false}
                  inputAttributes={{ "aria-label": `Import to, ${label}` }}
                  onAddNew={onAddAccount ? () => onAddAccount(account.type === "credit" ? "credit-card" : "bank", (ledgerAccount) => update(account.accountId, { ledgerAccount })) : undefined}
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
    </SidePanel>
  );
}
