"use client";

import { ChevronDown } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { useDeleteQuestion } from "@/components/transactions/delete-entry-button";
import { JournalEntryBody } from "@/components/transactions/journal-entry-body";
import { copyLines, downloadCsv } from "@/components/transactions/journal-entry-form";
import { FullScreenForm, TOOLBAR_LINK } from "@/components/transactions/full-screen-form";
import { useJournalForm, useLeaveForm } from "@/components/transactions/use-journal-form";
import { Button } from "@/components/ui/button";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { DropdownMenu, type DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { RetryButton } from "@/components/ui/retry-button";
import { useToast } from "@/components/ui/toast/toast-context";
import { EditEntryDocument, EditTransactionDocument } from "@/graphql/generated/ledger/edit-entry";
import { accountNames } from "@/lib/accounts/account-display";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { useAllows } from "@/lib/companies/use-key-holder";
import { sendLedgerRequests, useLedgerQuery } from "@/lib/gl-node/use-ledger-query";
import type { ProjectRecord } from "@/lib/projects/projects";
import { useProjectList } from "@/lib/projects/use-project-list";
import { currentEntry, DISCARD_QUESTION, editForm, editInput, formSnapshot, FROM_BANK_NOTE, type EditableEntry } from "@/lib/transactions/edit-entry";
import { linesAsCsv, type FormAccount } from "@/lib/transactions/journal-entry";
import { DELETED_MEANWHILE, saveRefusal } from "@/lib/transactions/save-refusal";
import { NOT_IN_BOOKS } from "@/lib/transactions/transaction-rows";

// *History*: the transaction's window over the form, loaded with the click.
const TransactionDialog = dynamic(() => import("@/components/transactions/transaction-dialog").then((loaded) => loaded.TransactionDialog), { ssr: false });

type EditFormProperties = {
  entry: EditableEntry;
  accounts: readonly FormAccount[];
  accountsReady: boolean;
  accountsError: unknown;
  onAccountsChanged: () => void;
  /** The project records asked with the entry; null until they're in. */
  projectRecords: readonly ProjectRecord[] | null;
  /** Reads the entry again and opens it as it is now, what was typed set aside. */
  onShowLatest: () => void;
};

/**
 * A saved transaction in the Journal Entry form (docs/parity/editing.md,
 * part 2), whatever its type, sent whole to `editTransaction`, with what
 * the form doesn't show as it was. *Cancel*; *Print* and *More*; *Save and
 * close*. Closing with changes typed asks first.
 */
function EditForm({ entry, accounts, accountsReady, accountsError, onAccountsChanged, projectRecords, onShowLatest }: EditFormProperties) {
  const { toast } = useToast();
  const { active } = useCompanies();
  const allows = useAllows();
  const leave = useLeaveForm();
  const [opening] = useState(() => editForm(entry));
  const [opened] = useState(() => formSnapshot(opening));
  const state = useJournalForm({ initial: opening, accounts, onAccountsChanged });
  const { form, saving, setSaving, setError } = state;
  const changed = formSnapshot(form) !== opened;
  // Someone changed or deleted it meanwhile: *Show the latest* beside what saving said.
  const [showLatest, setShowLatest] = useState(false);
  const [history, setHistory] = useState(false);
  const names = accountNames(accounts);
  const projects = useProjectList(projectRecords);
  const remove = useDeleteQuestion({
    txid: entry.txid,
    // A withdrawn one can't go back to Pending: the usual question, with no choice.
    fromBank: opening.fromBank && entry.bankChange?.kind !== "REMOVED",
    names,
    onDeleted: leave,
    onRefused: (refusal) => {
      setError(refusal?.text ?? null);
      setShowLatest(refusal?.showLatest ?? false);
    }
  });

  async function close() {
    if (changed && !(await requestConfirmation(DISCARD_QUESTION))) return;
    leave();
  }

  async function save() {
    // Nothing typed: nothing to send.
    if (!changed) {
      leave();
      return;
    }
    const input = await state.checked();
    if (input === null || !active) return;
    setSaving(true);
    setShowLatest(false);
    try {
      // Sent again after no answer, it's written once: gl-node answers `alreadyExisted`.
      await sendLedgerRequests(active, [{ operation: EditTransactionDocument.toString(), variables: { txid: entry.txid, input: editInput(input, opening.kept) } }], new AbortController().signal);
      toast({ variant: "success", title: "Changes saved" });
      leave();
    } catch (cause) {
      const refusal = saveRefusal(cause, names, active.nodeUrl);
      setError(refusal.text);
      setShowLatest(refusal.latestTxid !== null);
    } finally {
      setSaving(false);
    }
  }

  const moreItems: DropdownMenuItem[] = [
    { label: "Copy", onSelect: () => copyLines(form.lines) || toast({ variant: "error", title: "Could not copy this entry" }) },
    ...(allows("deleteTransactions") ? [{ label: "Delete", onSelect: remove.start }] : []),
    { label: "History", onSelect: () => setHistory(true) }
  ];

  const toolbar = (
    <button type="button" onClick={() => downloadCsv(linesAsCsv(form.lines, names, projects))} className={TOOLBAR_LINK}>
      Export CSV
    </button>
  );

  const footer = (
    <>
      <Button variant="secondary" onClick={() => void close()}>
        Cancel
      </Button>
      <div className="flex items-center gap-6">
        <button type="button" onClick={() => window.print()} className="text-base text-[var(--color-text-global)] hover:underline">
          Print
        </button>
        <DropdownMenu
          align="left"
          side="above"
          items={moreItems}
          trigger={(attributes) => (
            <button {...attributes} type="button" className="flex items-center gap-1 text-base text-[var(--color-text-global)] hover:underline">
              More
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        />
      </div>
      <Button disabled={saving || remove.deleting} onClick={() => void save()}>
        {saving ? "Saving..." : "Save and close"}
      </Button>
    </>
  );

  return (
    <FullScreenForm title={form.reference.trim() === "" ? "Journal Entry" : `Journal Entry #${form.reference.trim()}`} onClose={() => void close()} toolbar={toolbar} footer={footer}>
      <JournalEntryBody
        state={state}
        accounts={accounts}
        accountsReady={accountsReady}
        accountsError={accountsError}
        onAccountsChanged={onAccountsChanged}
        projects={projects}
        dateNote={{ text: opening.fromBank ? FROM_BANK_NOTE : null, tone: "plain" }}
        dateLocked={opening.fromBank}
        severalCurrencies={opening.severalCurrencies}
        errorAction={
          showLatest ? (
            <Button variant="secondary" size="sm" onClick={onShowLatest}>
              Show the latest
            </Button>
          ) : null
        }
      />
      {remove.question}
      {history && active ? <TransactionDialog txid={entry.txid} entry={null} names={names} nodeUrl={active.nodeUrl} onClose={() => setHistory(false)} fromForm /> : null}
    </FullScreenForm>
  );
}

/** The form's frame while the entry loads, or with why it can't open. */
function Waiting({ children }: { children: React.ReactNode }) {
  const leave = useLeaveForm();
  return (
    <FullScreenForm title="Journal Entry" onClose={leave} footer={null}>
      <div className="px-6 pt-5 text-sm">{children}</div>
    </FullScreenForm>
  );
}

/**
 * `/app/journal?edit=<txid>` (docs/parity/editing.md, part 2): the entry
 * and the accounts in one request, then the form. An old version's txid
 * opens the entry as it is now. Once open, the form keeps what was typed
 * whatever later answers say, until *Show the latest*.
 */
export function JournalEntryEdit({ txid }: { txid: string }) {
  const router = useRouter();
  const { active } = useCompanies();
  const answer = useLedgerQuery(EditEntryDocument, { txid });
  const [entry, setEntry] = useState<EditableEntry | null>(null);
  const loaded = answer.loading ? null : currentEntry(answer.data);
  // The first answer that has it opens the form; later ones (an account added) don't replace what was typed.
  if (entry === null && loaded !== null) setEntry(loaded);
  const current = answer.loading ? undefined : answer.data?.entryHistory?.currentTxid;
  const elsewhere = entry === null && typeof current === "string" && current !== txid;
  useEffect(() => {
    if (elsewhere) router.replace(`/app/journal?edit=${current}`);
  }, [elsewhere, current, router]);

  if (entry !== null) {
    return (
      <EditForm
        key={entry.txid}
        entry={entry}
        accounts={answer.data?.accounts ?? []}
        accountsReady={answer.data !== null}
        accountsError={answer.error}
        onAccountsChanged={answer.retry}
        projectRecords={answer.data?.records ?? null}
        onShowLatest={() => {
          setEntry(null);
          answer.retry();
        }}
      />
    );
  }
  if (answer.error !== null) {
    return (
      <Waiting>
        <span role="alert" className="flex flex-col items-start gap-3 text-[var(--color-negative)]">
          {connectionErrorMessage(answer.error, active?.nodeUrl ?? "")}
          <RetryButton error={answer.error} onRetry={answer.retry} />
        </span>
      </Waiting>
    );
  }
  if (answer.loading || answer.data === null || elsewhere) return <Waiting>Loading…</Waiting>;
  const history = answer.data.entryHistory;
  return (
    <Waiting>
      <p role="alert" className="text-[var(--color-negative)]">
        {history !== null && history.currentTxid === null ? DELETED_MEANWHILE : NOT_IN_BOOKS}
      </p>
    </Waiting>
  );
}
