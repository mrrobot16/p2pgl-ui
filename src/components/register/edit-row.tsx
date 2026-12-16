"use client";

import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";

import { EntryRowFields, useEntryRowFields, type EntryRowHandle, type ScreenRows } from "@/components/register/entry-row-fields";
import { EntryRowWaiting } from "@/components/register/entry-row-waiting";
import { useRegisterColumns } from "@/components/register/register-columns";
import { useEntrySave } from "@/components/register/use-entry-save";
import { useDeleteQuestion } from "@/components/transactions/delete-entry-button";
import { Button } from "@/components/ui/button";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { RetryButton } from "@/components/ui/retry-button";
import { useToast } from "@/components/ui/toast/toast-context";
import { EditEntryDocument } from "@/graphql/generated/ledger/edit-entry";
import { useEscape } from "@/hooks/use-escape";
import { accountNames } from "@/lib/accounts/account-display";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { useAllows } from "@/lib/companies/use-key-holder";
import { useLedgerQuery } from "@/lib/gl-node/use-ledger-query";
import type { Project } from "@/lib/projects/projects";
import { useProjectList } from "@/lib/projects/use-project-list";
import { editRow, editRowInput, rowSnapshot, type EditRow as EditRowShown } from "@/lib/register/edit-row";
import { checkEntryRow, type EntryAccount } from "@/lib/register/entry-row";
import { currentEntry, DISCARD_QUESTION, FROM_BANK_NOTE, type EditableEntry } from "@/lib/transactions/edit-entry";
import { DELETED_MEANWHILE } from "@/lib/transactions/save-refusal";
import { NOT_IN_BOOKS } from "@/lib/transactions/transaction-rows";

type RowPlace = {
  /** The register's account. */
  account: string;
  /** The two amount columns' headings. */
  columns: readonly [string, string];
  rows: ScreenRows;
  handle: Ref<EntryRowHandle>;
  /** Saved or deleted: the row closes and the register reads again. */
  onSaved: () => void;
  onClose: () => void;
  /**
   * *Edit*, and an entry that doesn't fit the row: the Journal Entry form.
   * The screen's own router: `next/navigation` in this chunk split the code
   * every page shares, adding 1 KB to every page (docs/plan.md, step 30).
   */
  onOpenForm: (txid: string) => void;
};

type EditRowFormProperties = RowPlace & {
  entry: EditableEntry;
  shown: EditRowShown;
  accounts: readonly EntryAccount[];
  projects: readonly Project[] | null;
  accountsReady: boolean;
  accountsError: unknown;
  onAccountsChanged: () => void;
  /** Reads the entry again and opens it as it is now, what was typed set aside. */
  onShowLatest: () => void;
};

/**
 * A transaction in the register's own row (docs/parity/editing.md, part 3):
 * the row of *Add check*, filled in, with *Delete*, *Edit* (the form),
 * *Cancel* and *Save*. A bank entry's date and bank line are greyed.
 */
function EditRowForm({ entry, shown, accounts, projects, accountsReady, accountsError, onAccountsChanged, onShowLatest, account: ownAccount, columns, rows, handle, onSaved, onClose, onOpenForm }: EditRowFormProperties) {
  const { toast } = useToast();
  const { active } = useCompanies();
  const allows = useAllows();
  const fields = useEntryRowFields({ type: shown.form.type, ownAccount, rows, accounts, start: shown.form });
  const [opened] = useState(() => rowSnapshot(shown.form));
  const changed = rowSnapshot(fields.form) !== opened;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Someone changed or deleted it meanwhile: *Show the latest* beside what was said.
  const [showLatest, setShowLatest] = useState(false);
  const saveEntry = useEntrySave(accounts, ownAccount, onAccountsChanged);
  const remove = useDeleteQuestion({
    txid: entry.txid,
    // A withdrawn one can't go back to Pending: the usual question, with no choice.
    fromBank: shown.fromBank && entry.bankChange?.kind !== "REMOVED",
    names: accountNames(accounts),
    onDeleted: onClose,
    onRefused: (refusal) => {
      setError(refusal?.text ?? null);
      setShowLatest(refusal?.showLatest ?? false);
    }
  });

  const dateReference = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!shown.fromBank) dateReference.current?.focus();
  }, [shown.fromBank]);
  useEscape(true, () => void close());

  async function mayDiscard(): Promise<boolean> {
    if (saving || remove.deleting) return false;
    return !changed || (await requestConfirmation(DISCARD_QUESTION));
  }
  useImperativeHandle(handle, () => ({ mayDiscard }));

  async function close() {
    if (await mayDiscard()) onClose();
  }

  async function openForm() {
    if (await mayDiscard()) onOpenForm(entry.txid);
  }

  async function save() {
    // Nothing typed: nothing to send.
    if (!changed) {
      onClose();
      return;
    }
    const checked = checkEntryRow(fields.form, ownAccount);
    if (!checked.ok) {
      setError(checked.error);
      return;
    }
    setSaving(true);
    setError(null);
    setShowLatest(false);
    const lines = fields.form.lines;
    const outcome = await saveEntry(checked.input, { txid: entry.txid, prepare: (input) => editRowInput(input, shown, lines) });
    setSaving(false);
    if (!outcome.saved) {
      setError(outcome.error);
      setShowLatest(outcome.latestTxid !== null);
      return;
    }
    toast({ variant: "success", title: "Changes saved" });
    onSaved();
  }

  const busy = saving || remove.deleting;
  return (
    <>
      <EntryRowFields
        fields={fields}
        accounts={accounts}
        projects={projects}
        accountsReady={accountsReady}
        onAccountsChanged={onAccountsChanged}
        columns={columns}
        typeLabel={shown.typeLabel}
        locks={{ date: shown.fromBank, amount: shown.amountLocked, account: shown.accountLocked }}
        dateReference={dateReference}
        notes={
          <>
            {shown.fromBank ? <p className="text-[var(--color-text-primary)]">{FROM_BANK_NOTE}</p> : null}
            {error !== null || accountsError !== null ? (
              <p role="alert" className="flex flex-wrap items-center gap-3 text-[var(--color-negative)]">
                {error ?? connectionErrorMessage(accountsError, active?.nodeUrl ?? "")}
                {showLatest ? (
                  <Button variant="secondary" size="sm" onClick={onShowLatest}>
                    Show the latest
                  </Button>
                ) : null}
              </p>
            ) : null}
          </>
        }
        buttons={
          <>
            {allows("deleteTransactions") ? (
              <Button variant="secondary" disabled={busy} onClick={remove.start}>
                {remove.deleting ? "Deleting…" : "Delete"}
              </Button>
            ) : null}
            <Button variant="secondary" disabled={busy} onClick={() => void openForm()}>
              Edit
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => void close()}>
              Cancel
            </Button>
            <Button variant="primary" disabled={busy || !accountsReady} onClick={() => void save()}>
              {saving ? "Saving..." : "Save"}
            </Button>
          </>
        }
      />
      {remove.question}
    </>
  );
}

/** The row while it can't open: what happened, and *Cancel*. */
function RowMessage({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const { columnCount } = useRegisterColumns();
  return (
    <tr className="border-y-[3px] border-[var(--color-form-row-border)] bg-[var(--color-form-row-background)]">
      <td colSpan={columnCount} className="px-3.5 py-3">
        <div className="flex items-center justify-between gap-6 text-sm">
          {children}
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </td>
    </tr>
  );
}

/**
 * A row of the register opened to edit (docs/parity/editing.md, part 3):
 * the entry and the accounts in one request, then the row; one that
 * doesn't fit opens in the form. An old version opens as it is now. Once
 * open, the row keeps what was typed whatever later answers say, until
 * *Show the latest*.
 */
export function EditRow({ txid: openedTxid, ...place }: RowPlace & { txid: string }) {
  const { active } = useCompanies();
  const [txid, setTxid] = useState(openedTxid);
  const answer = useLedgerQuery(EditEntryDocument, { txid });
  const projects = useProjectList(answer.data?.records ?? null);
  const [entry, setEntry] = useState<EditableEntry | null>(null);
  const loaded = answer.loading ? null : currentEntry(answer.data);
  // The first answer that has it opens the row; later ones (an account added) don't replace what was typed.
  if (entry === null && loaded !== null) setEntry(loaded);
  const current = answer.loading ? undefined : answer.data?.entryHistory?.currentTxid;
  if (entry === null && typeof current === "string" && current !== txid) setTxid(current);
  const shown = entry === null ? null : editRow(entry, place.account);
  const misfit = entry !== null && shown === null;
  const { onOpenForm } = place;
  useEffect(() => {
    if (misfit) onOpenForm(entry.txid);
  }, [misfit, entry, onOpenForm]);

  if (entry !== null && shown !== null) {
    return (
      <EditRowForm
        key={entry.txid}
        entry={entry}
        shown={shown}
        accounts={answer.data?.accounts ?? []}
        projects={projects}
        accountsReady={answer.data !== null}
        accountsError={answer.error}
        onAccountsChanged={answer.retry}
        onShowLatest={() => {
          setEntry(null);
          answer.retry();
        }}
        {...place}
      />
    );
  }
  if (answer.error !== null) {
    return (
      <RowMessage onClose={place.onClose}>
        <span role="alert" className="flex items-center gap-3 text-[var(--color-negative)]">
          {connectionErrorMessage(answer.error, active?.nodeUrl ?? "")}
          <RetryButton error={answer.error} onRetry={answer.retry} />
        </span>
      </RowMessage>
    );
  }
  if (answer.loading || answer.data === null || misfit || (typeof current === "string" && current !== txid)) return <EntryRowWaiting />;
  const history = answer.data.entryHistory;
  return (
    <RowMessage onClose={place.onClose}>
      <p role="alert" className="text-[var(--color-negative)]">
        {history !== null && history.currentTxid === null ? DELETED_MEANWHILE : NOT_IN_BOOKS}
      </p>
    </RowMessage>
  );
}
