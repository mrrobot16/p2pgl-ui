"use client";

import { ChevronDown, Copy } from "lucide-react";
import { useRef, useState } from "react";

import { DateNote, JournalEntryBody } from "@/components/transactions/journal-entry-body";
import { FullScreenForm, TOOLBAR_LINK } from "@/components/transactions/full-screen-form";
import { useJournalForm, useLeaveForm } from "@/components/transactions/use-journal-form";
import { Button } from "@/components/ui/button";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { InputField } from "@/components/ui/input-field";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast/toast-context";
import { AppendJournalEntryDocument, JournalEntryAccountsDocument, type AppendJournalEntryMutation, type TransactionInput } from "@/graphql/generated/ledger/journal-entry";
import { accountNames } from "@/lib/accounts/account-display";
import { useCompanies } from "@/lib/companies/use-companies";
import { sendLedgerRequests, useLedgerQuery } from "@/lib/gl-node/use-ledger-query";
import { useProjectList } from "@/lib/projects/use-project-list";
import { todayIsoDate } from "@/lib/reports/dates";
import { attemptFor, nextReference, withEntryId, type EntryAttempt } from "@/lib/transactions/entry-metadata";
import { blankLine, defaultReversalDate, linesAsCsv, linesFromPaste, projectOnNewLine, reversalDateNote, reversalOf, STARTING_LINE_COUNT, startingLines, type JournalLine } from "@/lib/transactions/journal-entry";
import type { ReversalForm } from "@/lib/transactions/reverse-entry";
import { saveRefusal } from "@/lib/transactions/save-refusal";

const RED_LINK = "text-left text-sm font-semibold text-[var(--color-negative)] hover:underline disabled:cursor-not-allowed disabled:opacity-50";
/** Where *Copy* leaves the lines for the new tab it opens (the old app's way). */
export const COPY_STORAGE_KEY = "newgl:journal-copy:v1";

type CopiedLine = Pick<JournalLine, "account" | "debit" | "credit" | "description" | "project">;

/** Takes the lines *Copy* left for this tab, once. */
function takeCopiedLines(): JournalLine[] | null {
  try {
    if (new URLSearchParams(window.location.search).get("copy") !== "1") return null;
    const stored = window.localStorage.getItem(COPY_STORAGE_KEY);
    window.localStorage.removeItem(COPY_STORAGE_KEY);
    const lines = stored ? (JSON.parse(stored) as Partial<CopiedLine>[]) : [];
    return lines.length > 0 ? lines.map((line) => ({ ...blankLine(), account: line.account ?? "", debit: line.debit ?? "", credit: line.credit ?? "", description: line.description ?? "", project: projectOnNewLine(line.account ?? "", line.project ?? "") })) : null;
  } catch {
    return null;
  }
}

/** *Copy*: the lines (account, amounts, description, project) to a new tab's new entry; false when they can't be left there. */
export function copyLines(lines: readonly JournalLine[]): boolean {
  try {
    const copied: CopiedLine[] = lines.map(({ account, debit, credit, description, project }) => ({ account, debit, credit, description, project }));
    window.localStorage.setItem(COPY_STORAGE_KEY, JSON.stringify(copied));
  } catch {
    return false;
  }
  window.open("/app/journal?copy=1", "_blank");
  return true;
}

export function downloadCsv(text: string) {
  const address = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = address;
  link.download = "journal-lines.csv";
  link.click();
  URL.revokeObjectURL(address);
}

function openingLines(reversal: ReversalForm | null): JournalLine[] {
  if (reversal) return reversal.lines;
  // The company gate renders this only in the browser, after storage is read, so the copied lines can be read here.
  const copied = takeCopiedLines();
  return copied ? [...copied, ...Array.from({ length: Math.max(0, STARTING_LINE_COUNT - copied.length) }, blankLine)] : startingLines();
}

/**
 * The Journal Entry form for a new entry (docs/parity/transactions.md, 6b):
 * one balanced entry written with `appendTransaction`. Each carries its own
 * `ui-id`, its type and its *Journal no.* (docs/parity/entry-metadata.md).
 * *Reverse* opens it filled with `reversal`; `notice` says why an
 * address's entry can't be.
 */
export function JournalEntryForm({ reversal = null, notice = null }: { reversal?: ReversalForm | null; notice?: string | null }) {
  const { toast } = useToast();
  const { active } = useCompanies();
  const leave = useLeaveForm();
  const accountsAnswer = useLedgerQuery(JournalEntryAccountsDocument, {});
  const accounts = accountsAnswer.data?.accounts ?? [];
  const projects = useProjectList(accountsAnswer.data?.records ?? null);
  const [opening] = useState(() => ({
    date: reversal?.date ?? todayIsoDate(),
    reference: reversal?.reference ?? "",
    payee: "",
    currency: reversal?.currency ?? "",
    memo: reversal?.memo ?? "",
    lines: openingLines(reversal)
  }));
  const state = useJournalForm({ initial: opening, accounts, onAccountsChanged: () => accountsAnswer.retry() });
  const { form, saving, setSaving, setError } = state;
  // A reversed entry's payee and line descriptions, which aren't carried over.
  const [leftOut, setLeftOut] = useState(reversal?.leftOut ?? false);
  // The entry *Reverse* filled this form from: a journal date before its date gets a note.
  const [reversedDate, setReversedDate] = useState<string | null>(reversal?.reversedDate ?? null);
  const [reversalDate, setReversalDate] = useState<string | null>(null);
  // The last entry and reversal sent without an answer that they were written: saved again unchanged, they keep their ui-id.
  const lastEntryAttempt = useRef<EntryAttempt | null>(null);
  const lastReversalAttempt = useRef<EntryAttempt | null>(null);

  function clearForm(nextNumber = "") {
    state.fill({ ...form, reference: nextNumber, payee: "", memo: "", lines: startingLines() });
    setLeftOut(false);
    setReversedDate(null);
  }

  /** Sends `input` with its ui-id: the last attempt's when it's the same entry again, else a new one. */
  async function writeOnce(input: TransactionInput, last: { current: EntryAttempt | null }): Promise<AppendJournalEntryMutation["appendTransaction"]> {
    if (!active) throw new Error("No company is open.");
    last.current = attemptFor(input, last.current, () => crypto.randomUUID());
    const variables = { input: withEntryId(input, last.current.id) };
    const [answer] = (await sendLedgerRequests(active, [{ operation: AppendJournalEntryDocument.toString(), variables }], new AbortController().signal)) as AppendJournalEntryMutation[];
    return answer.appendTransaction;
  }

  /** Why it wasn't saved, in the form's words. */
  function refused(cause: unknown): string {
    return saveRefusal(cause, accountNames(accounts), active?.nodeUrl ?? "").text;
  }

  async function save(after: "new" | "close", reverseOn: string | null = null) {
    const input = await state.checked();
    if (input === null) return;
    setSaving(true);
    try {
      let written: AppendJournalEntryMutation["appendTransaction"];
      try {
        written = await writeOnce(input, lastEntryAttempt);
      } catch (cause) {
        setError(refused(cause));
        return;
      }
      if (reverseOn) {
        try {
          await writeOnce(reversalOf(input, reverseOn), lastReversalAttempt);
        } catch (cause) {
          setError(`The entry was saved, but its reversal wasn't: ${refused(cause)}`);
          return;
        }
      }
      lastEntryAttempt.current = null;
      lastReversalAttempt.current = null;
      if (reverseOn) toast({ variant: "success", title: "Journal entry saved and reversed" });
      // Only a retry carries a ui-id gl-node has seen: the first try got through and its answer was lost.
      else if (written.alreadyExisted) toast({ variant: "success", title: "Journal entry saved", description: "It had reached the books before the connection dropped; it's there once." });
      else toast({ variant: "success", title: "Journal entry saved" });
      // A saved reversal leaves the address: a reload starts a new entry, not the reversal again.
      if (reversal) window.history.replaceState(null, "", "/app/journal");
      if (after === "close") leave();
      else clearForm(nextReference(form.reference));
    } finally {
      setSaving(false);
    }
  }

  async function pasteLines() {
    try {
      state.set.lines(linesFromPaste(await navigator.clipboard.readText(), accounts, projects));
    } catch {
      toast({ variant: "error", title: "Couldn't read the clipboard", description: "Allow clipboard access and try again." });
    }
  }

  const toolbar = (
    <>
      <button type="button" onClick={() => downloadCsv(linesAsCsv(form.lines, accountNames(accounts), projects))} className={TOOLBAR_LINK}>
        Export CSV
      </button>
      <button type="button" onClick={() => void pasteLines()} className={TOOLBAR_LINK}>
        Paste Excel
      </button>
      <button
        type="button"
        onClick={() => copyLines(form.lines) || toast({ variant: "error", title: "Could not copy this entry" })}
        className="flex h-9 items-center gap-1.5 rounded-md px-2 text-sm text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]"
      >
        <Copy className="h-5 w-5" aria-hidden="true" />
        Copy
      </button>
    </>
  );

  const footer = (
    <>
      <div className="flex items-center gap-3">
        <Button variant="secondary" onClick={leave}>
          Cancel
        </Button>
        <Button variant="secondary" onClick={() => clearForm()}>
          Clear
        </Button>
      </div>
      <button type="button" onClick={() => window.print()} className="text-base text-[var(--color-text-global)] hover:underline">
        Print
      </button>
      <div className="flex items-center">
        <Button className="!rounded-r-none" disabled={saving} onClick={() => void save("new")}>
          {saving ? "Saving..." : "Save and new"}
        </Button>
        <DropdownMenu
          align="right"
          side="above"
          items={[{ label: "Save and close", onSelect: () => void save("close") }]}
          trigger={(attributes) => (
            <Button {...attributes} className="!min-w-0 !rounded-l-none border-l border-l-white/30 px-2" aria-label="More save options" disabled={saving}>
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}
        />
      </div>
    </>
  );

  return (
    <FullScreenForm title={form.reference.trim() === "" ? "Journal Entry" : `Journal Entry #${form.reference.trim()}`} onClose={leave} toolbar={toolbar} footer={footer}>
      <JournalEntryBody
        state={state}
        accounts={accounts}
        accountsReady={accountsAnswer.data !== null}
        accountsError={accountsAnswer.error}
        onAccountsChanged={() => accountsAnswer.retry()}
        projects={projects}
        notice={notice}
        dateNote={{ text: reversalDateNote(form.date, reversedDate), tone: "warning" }}
        linesNote={leftOut ? <p className="mb-3 text-sm text-[var(--color-text-primary)]">The payee and the lines&apos; descriptions aren&apos;t carried over.</p> : null}
        lineActions={
          <button type="button" className={`${RED_LINK} ml-2`} disabled={saving} onClick={() => !state.filledIn() && setReversalDate(defaultReversalDate(form.date))}>
            Save and Reverse
          </button>
        }
      />

      <Modal open={reversalDate !== null} onClose={() => setReversalDate(null)} title="Save and Reverse" size="sm">
        <p className="mb-3 text-sm">Saves this entry, then a second entry with every debit and credit swapped on the date below.</p>
        <InputField label="Reversal date" type="date" value={reversalDate ?? ""} onChange={(event) => setReversalDate(event.target.value)} />
        <DateNote note={reversalDateNote(reversalDate ?? "", form.date)} />
        <div className="mt-4 flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setReversalDate(null)}>
            Cancel
          </Button>
          <Button
            disabled={!reversalDate || saving}
            onClick={() => {
              const reverseOn = reversalDate;
              setReversalDate(null);
              void save("new", reverseOn);
            }}
          >
            Save and Reverse
          </Button>
        </div>
      </Modal>
    </FullScreenForm>
  );
}
