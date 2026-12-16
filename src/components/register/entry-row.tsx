"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";

import { EntryRowFields, useEntryRowFields, type EntryRowHandle, type ScreenRows } from "@/components/register/entry-row-fields";
import { useEntrySave } from "@/components/register/use-entry-save";
import { Button } from "@/components/ui/button";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast/toast-context";
import { JournalEntryAccountsDocument } from "@/graphql/generated/ledger/journal-entry";
import { RegisterBankImportsDocument } from "@/graphql/generated/ledger/register-entry";
import { useEscape } from "@/hooks/use-escape";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { useLedgerQuery } from "@/lib/gl-node/use-ledger-query";
import { useProjectList } from "@/lib/projects/use-project-list";
import { checkEntryRow } from "@/lib/register/entry-row";
import { entryTypeLabel, type RegisterEntryType } from "@/lib/register/entry-types";

const BANK_NOTE = "This account imports from your bank. When the bank brings this transaction in, exclude it there so it isn't counted twice.";

type EntryRowProperties = {
  type: RegisterEntryType;
  /** The register's account. */
  account: string;
  /** The two amount columns' headings. */
  columns: readonly [string, string];
  rows: ScreenRows;
  handle: Ref<EntryRowHandle>;
  onSaved: () => void;
  onClose: () => void;
};

/**
 * The register's entry row (docs/parity/register.md, *Entering
 * transactions*): the old app's, at the top of the table, in its columns.
 * A saved entry leaves a new row, of the same type and date.
 */
export function EntryRow({ type, account: ownAccount, columns, rows, handle, onSaved, onClose }: EntryRowProperties) {
  const { toast } = useToast();
  const { active } = useCompanies();
  const accountsAnswer = useLedgerQuery(JournalEntryAccountsDocument, {});
  const accounts = accountsAnswer.data?.accounts ?? [];
  const projects = useProjectList(accountsAnswer.data?.records ?? null);
  // Refused where the node doesn't hold the company's banks: no note then.
  const imports = useLedgerQuery(RegisterBankImportsDocument, {});
  const importsFromBank = imports.data?.connectedBanks.some((bank) => bank.accounts.some((each) => each.ledgerAccount === ownAccount)) ?? false;
  const fields = useEntryRowFields({ type, ownAccount, rows, accounts });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saveEntry = useEntrySave(accounts, ownAccount, accountsAnswer.retry);

  const dateReference = useRef<HTMLInputElement>(null);
  useEffect(() => dateReference.current?.focus(), []);
  useEscape(true, () => void close());

  async function mayDiscard(): Promise<boolean> {
    if (saving) return false;
    return !fields.typed || (await requestConfirmation({ title: "Discard this transaction?", message: "What you typed won't be kept.", cancelLabel: "Keep editing", confirmLabel: "Discard" }));
  }
  useImperativeHandle(handle, () => ({ mayDiscard }));

  async function close() {
    if (await mayDiscard()) onClose();
  }

  async function save() {
    const checked = checkEntryRow(fields.form, ownAccount);
    if (!checked.ok) {
      setError(checked.error);
      return;
    }
    setSaving(true);
    setError(null);
    const outcome = await saveEntry(checked.input);
    setSaving(false);
    if (!outcome.saved) {
      setError(outcome.error);
      return;
    }
    // Only a retry carries a ui-id gl-node has seen: the first try got through and its answer was lost.
    const description = outcome.alreadyExisted ? "It had reached the books before the connection dropped; it's there once." : undefined;
    toast({ variant: "success", title: `${entryTypeLabel(type)} saved`, description });
    fields.startNext();
    onSaved();
    dateReference.current?.focus();
  }

  return (
    <EntryRowFields
      fields={fields}
      accounts={accounts}
      projects={projects}
      accountsReady={accountsAnswer.data !== null}
      onAccountsChanged={accountsAnswer.retry}
      columns={columns}
      typeLabel={entryTypeLabel(type)}
      dateReference={dateReference}
      notes={
        <>
          {importsFromBank ? <p className="text-[var(--color-text-primary)]">{BANK_NOTE}</p> : null}
          {error !== null || accountsAnswer.error !== null ? (
            <p role="alert" className="text-[var(--color-negative)]">
              {error ?? connectionErrorMessage(accountsAnswer.error, active?.nodeUrl ?? "")}
            </p>
          ) : null}
        </>
      }
      buttons={
        <>
          <Button variant="secondary" disabled={saving} onClick={() => void close()}>
            Cancel
          </Button>
          <Button variant="primary" disabled={saving || accountsAnswer.data === null} onClick={() => void save()}>
            {saving ? "Saving..." : "Save"}
          </Button>
        </>
      }
    />
  );
}
