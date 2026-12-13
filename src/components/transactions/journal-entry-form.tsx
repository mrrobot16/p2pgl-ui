"use client";

import { ChevronDown, Copy } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { useOpenEarlier } from "@/components/banking/use-open-earlier";
import { FullScreenForm, TOOLBAR_LINK } from "@/components/transactions/full-screen-form";
import { JournalLines } from "@/components/transactions/journal-lines";
import { Button } from "@/components/ui/button";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { FIELD_BASE_CLASSES } from "@/components/ui/field-styles";
import { InputField } from "@/components/ui/input-field";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast/toast-context";
import { AppendJournalEntryDocument, JournalEntryAccountsDocument, type AppendJournalEntryMutation, type TransactionInput } from "@/graphql/generated/ledger/journal-entry";
import { accountNames, searchWords } from "@/lib/accounts/account-display";
import { savedMessage } from "@/lib/accounts/account-messages";
import { openEarlierQuestion } from "@/lib/banking/open-earlier";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { useAllows } from "@/lib/companies/use-key-holder";
import { documentLoadedAt, openedOn } from "@/lib/navigation/first-page";
import { rememberedAddress } from "@/lib/navigation/remembered-addresses";
import { lateEntryAccounts } from "@/lib/register/entry-row";
import { sendLedgerRequests, useLedgerQuery } from "@/lib/gl-node/use-ledger-query";
import { todayIsoDate } from "@/lib/reports/dates";
import { attemptFor, nextReference, withEntryId, type EntryAttempt } from "@/lib/transactions/entry-metadata";
import { STARTING_LINE_COUNT, balancingFill, blankLine, checkEntry, currencyChoices, defaultReversalDate, linesAsCsv, linesFromPaste, openAccounts, reversalDateNote, reversalOf, startingLines, withoutZeroValueLines, type JournalLine } from "@/lib/transactions/journal-entry";
import type { ReversalForm } from "@/lib/transactions/reverse-entry";
import { accountTitle } from "@/lib/transactions/transaction-rows";

const LABEL = "mb-1 block text-sm text-[var(--color-text-primary)]";
const PLAIN_BUTTON = "rounded-md border border-[var(--color-field-border)] px-3 py-1.5 text-sm text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]";
const RED_BUTTON = "rounded-md border border-[var(--color-negative)] px-3 py-1.5 text-sm text-[var(--color-negative)] hover:bg-[var(--color-action-passive-subtle-hover)]";
const RED_LINK = "text-left text-sm font-semibold text-[var(--color-negative)] hover:underline disabled:cursor-not-allowed disabled:opacity-50";
/** Where *Copy* leaves the lines for the new tab it opens (the old app's way). */
const COPY_STORAGE_KEY = "newgl:journal-copy:v1";
const LIST_PATH = "/app/transactions";

// *New account*, opened from a line's *+ Add new*: its code waits for the click.
const AccountPanel = dynamic(() => import("@/components/accounts/account-panel").then((loaded) => loaded.AccountPanel), { ssr: false });

/** Takes the lines *Copy* left for this tab, once. */
function takeCopiedLines(): JournalLine[] | null {
  try {
    if (new URLSearchParams(window.location.search).get("copy") !== "1") return null;
    const stored = window.localStorage.getItem(COPY_STORAGE_KEY);
    window.localStorage.removeItem(COPY_STORAGE_KEY);
    const lines = stored ? (JSON.parse(stored) as Omit<JournalLine, "key">[]) : [];
    return lines.length > 0 ? lines.map((line) => ({ ...blankLine(), ...line })) : null;
  } catch {
    return null;
  }
}

function downloadCsv(text: string) {
  const address = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = address;
  link.download = "journal-lines.csv";
  link.click();
  URL.revokeObjectURL(address);
}

/** A reversal's date before its entry's (docs/parity/transactions.md): said under the date, in the warning colour; saving still works. */
function DateNote({ note, floating = false }: { note: string | null; floating?: boolean }) {
  // Floating: in the row's space below, so the fields beside it don't move.
  return note ? <p className={`mt-1 text-xs text-[var(--color-warning-text)] ${floating ? "absolute left-0 top-full w-max" : ""}`}>{note}</p> : null;
}

/**
 * The Journal Entry form (docs/parity/transactions.md, 6b): one balanced
 * entry written with `appendTransaction`. The ledger is append-only, so
 * the form only ever adds entries. Each carries its own `ui-id`, its type
 * and its *Journal no.* (docs/parity/entry-metadata.md). *Reverse* opens it
 * filled with `reversal`; `notice` says why an address's entry can't be.
 */
export function JournalEntryForm({ reversal = null, notice = null }: { reversal?: ReversalForm | null; notice?: string | null }) {
  const router = useRouter();
  const { toast } = useToast();
  const { active } = useCompanies();
  const allows = useAllows();
  const accountsAnswer = useLedgerQuery(JournalEntryAccountsDocument, {});
  const accounts = accountsAnswer.data?.accounts ?? [];
  // An account that opens after the journal date is opened earlier first, as the register's (docs/parity/transactions.md).
  const openEarlier = useOpenEarlier(() => accountsAnswer.retry());
  // A line's *+ Add new* (docs/parity/transactions.md): the line, and the name typed in its picker.
  const [adding, setAdding] = useState<{ lineKey: string; name: string } | null>(null);
  // Accounts opened from a line, until the list of accounts has them.
  const [added, setAdded] = useState<readonly string[]>([]);
  const currencies = currencyChoices(accounts);

  const [date, setDate] = useState(() => reversal?.date ?? todayIsoDate());
  const [reference, setReference] = useState(reversal?.reference ?? "");
  const [chosenCurrency, setChosenCurrency] = useState(reversal?.currency ?? "");
  const currency = chosenCurrency || currencies[0] || "";
  // The company gate renders this only in the browser, after storage is read, so the copied lines can be read here.
  const [lines, setLines] = useState<JournalLine[]>(() => {
    if (reversal) return reversal.lines;
    const copied = takeCopiedLines();
    return copied ? [...copied, ...Array.from({ length: Math.max(0, STARTING_LINE_COUNT - copied.length) }, blankLine)] : startingLines();
  });
  const [memo, setMemo] = useState(reversal?.memo ?? "");
  // A reversed entry's payee and line descriptions, which the form can't hold yet.
  const [leftOut, setLeftOut] = useState(reversal?.leftOut ?? false);
  // The entry *Reverse* filled this form from: a journal date before its date gets a note.
  const [reversedDate, setReversedDate] = useState<string | null>(reversal?.reversedDate ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reversalDate, setReversalDate] = useState<string | null>(null);
  // The last entry and reversal sent without an answer that they were written: saved again unchanged, they keep their ui-id.
  const lastEntryAttempt = useRef<EntryAttempt | null>(null);
  const lastReversalAttempt = useRef<EntryAttempt | null>(null);
  // Saving is in the footer and the message under the memo: bring it into view.
  const errorReference = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error) errorReference.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [error]);

  // Back where it came from, only to a page of the app: a tab that opened on the form has none behind it (docs/parity/transactions.md),
  // so it goes to the Transactions list as this tab last left it (docs/parity/app-shell.md).
  function leave() {
    if (window.opener) window.close();
    else {
      const loadedAt = documentLoadedAt();
      if (loadedAt === null || openedOn(loadedAt, window.location.pathname)) router.push(rememberedAddress(LIST_PATH));
      else router.back();
    }
  }

  function clearForm(nextNumber = "") {
    setReference(nextNumber);
    setLines(startingLines());
    setMemo("");
    setLeftOut(false);
    setReversedDate(null);
    setError(null);
  }

  /** Sends `input` with its ui-id: the last attempt's when it's the same entry again, else a new one. */
  async function writeOnce(input: TransactionInput, last: { current: EntryAttempt | null }): Promise<AppendJournalEntryMutation["appendTransaction"]> {
    last.current = attemptFor(input, last.current, () => crypto.randomUUID());
    return write(withEntryId(input, last.current.id));
  }

  async function write(input: TransactionInput): Promise<AppendJournalEntryMutation["appendTransaction"]> {
    if (!active) throw new Error("No company is open.");
    const [answer] = (await sendLedgerRequests(active, [{ operation: AppendJournalEntryDocument.toString(), variables: { input } }], new AbortController().signal)) as AppendJournalEntryMutation[];
    return answer.appendTransaction;
  }

  /** The one missing amount, filled in on Save: true when it was, so the person checks it and saves again. */
  function filledIn(): boolean {
    const filled = balancingFill(lines, currency);
    if (filled === null) return false;
    setLines(filled.lines);
    setError(filled.message);
    return true;
  }

  async function save(after: "new" | "close", reverseOn: string | null = null) {
    if (filledIn()) return;
    const checked = checkEntry({ date, reference, currency, memo, lines }, accounts);
    if (!checked.ok) {
      setError(checked.error);
      return;
    }
    // Opened from the entry's date, which covers a reversal on a later one too.
    const late = lateEntryAccounts(checked.input, accounts, null);
    if (late.length > 0) {
      if (!allows("openAccountEarlier")) {
        setError(openEarlierQuestion(late, checked.input.date, checked.input.date).message);
        return;
      }
      setError(null);
      if (!(await openEarlier(late, checked.input.date, checked.input.date))) return;
    }
    setSaving(true);
    setError(null);
    try {
      let written: AppendJournalEntryMutation["appendTransaction"];
      try {
        written = await writeOnce(checked.input, lastEntryAttempt);
      } catch (cause) {
        setError(connectionErrorMessage(cause, active?.nodeUrl ?? ""));
        return;
      }
      if (reverseOn) {
        try {
          await writeOnce(reversalOf(checked.input, reverseOn), lastReversalAttempt);
        } catch (cause) {
          setError(`The entry was saved, but its reversal wasn't: ${connectionErrorMessage(cause, active?.nodeUrl ?? "")}`);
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
      else clearForm(nextReference(reference));
    } finally {
      setSaving(false);
    }
  }

  async function pasteLines() {
    try {
      setLines(linesFromPaste(await navigator.clipboard.readText(), accounts));
    } catch {
      toast({ variant: "error", title: "Couldn't read the clipboard", description: "Allow clipboard access and try again." });
    }
  }

  function copyEntry() {
    try {
      window.localStorage.setItem(COPY_STORAGE_KEY, JSON.stringify(lines.map(({ account, debit, credit }) => ({ account, debit, credit }))));
    } catch {
      toast({ variant: "error", title: "Could not copy this entry" });
      return;
    }
    window.open("/app/journal?copy=1", "_blank");
  }

  const names = accountNames(accounts);
  const listedNames = openAccounts(accounts).map((account) => account.name);
  const accountOptions = [...listedNames, ...added.filter((name) => !listedNames.includes(name))].map((name) => ({ value: name, label: accountTitle(name, names), keywords: searchWords(name) }));
  const toolbar = (
    <>
      <button type="button" onClick={() => downloadCsv(linesAsCsv(lines, names))} className={TOOLBAR_LINK}>
        Export CSV
      </button>
      <button type="button" onClick={() => void pasteLines()} className={TOOLBAR_LINK}>
        Paste Excel
      </button>
      <button type="button" onClick={copyEntry} className="flex h-9 items-center gap-1.5 rounded-md px-2 text-sm text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]">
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
    <FullScreenForm title={reference.trim() === "" ? "Journal Entry" : `Journal Entry #${reference.trim()}`} onClose={leave} toolbar={toolbar} footer={footer}>
      <div className="px-6 pb-8 pt-5">
        {notice ? (
          <p role="alert" className="mb-4 text-sm text-[var(--color-negative)]">
            {notice}
          </p>
        ) : null}
        <div className="flex flex-wrap items-end gap-4 pb-6">
          <div className="relative w-[200px]">
            <InputField label="Journal date" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            <DateNote note={reversalDateNote(date, reversedDate)} floating />
          </div>
          <div className="w-[260px]">
            <InputField label="Journal no." value={reference} onChange={(event) => setReference(event.target.value)} />
          </div>
          <div className="w-[160px]">
            <Select label="Currency" value={currency} onChange={setChosenCurrency} options={currencies.map((code) => ({ value: code, label: code }))} placeholder="" allowCustomValue emptyMessage={null} />
          </div>
        </div>

        {accountsAnswer.error !== null ? (
          <p role="alert" className="mb-4 text-sm text-[var(--color-negative)]">
            {connectionErrorMessage(accountsAnswer.error, active?.nodeUrl ?? "")}
          </p>
        ) : null}
        {leftOut ? <p className="mb-3 text-sm text-[var(--color-text-primary)]">The payee and the lines&apos; descriptions aren&apos;t carried over.</p> : null}
        <JournalLines
          lines={lines}
          onChange={setLines}
          accountOptions={accountOptions}
          currency={currency}
          onAddAccount={allows("openAccount") && accountsAnswer.data ? (lineKey, name) => setAdding({ lineKey, name }) : undefined}
        />
        {adding && accountsAnswer.data ? (
          <AccountPanel
            mode={{ kind: "new", name: adding.name }}
            accounts={accounts}
            ask={async (operation, variables) => {
              if (!active) throw new Error("No company is open.");
              const [result] = await sendLedgerRequests(active, [{ operation, variables }], new AbortController().signal);
              return result;
            }}
            describe={(problem) => connectionErrorMessage(problem, active?.nodeUrl ?? "")}
            onClose={() => setAdding(null)}
            onSaved={(fullName, _created, shown) => {
              setLines((current) => current.map((line) => (line.key === adding.lineKey ? { ...line, account: fullName } : line)));
              setAdded((current) => [...current, fullName]);
              setAdding(null);
              toast({ variant: "success", title: savedMessage(shown, true) });
              accountsAnswer.retry();
            }}
          />
        ) : null}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" className={PLAIN_BUTTON} onClick={() => setLines([...lines, blankLine(), blankLine()])}>
            Add lines
          </button>
          <button type="button" className={PLAIN_BUTTON} onClick={() => setLines(startingLines())}>
            Clear all lines
          </button>
          <button type="button" className={RED_BUTTON} onClick={() => setLines(withoutZeroValueLines(lines))}>
            Clear 0 Value Lines
          </button>
          <button type="button" className={`${RED_LINK} ml-2`} disabled={saving} onClick={() => !filledIn() && setReversalDate(defaultReversalDate(date))}>
            Save and Reverse
          </button>
        </div>

        <div className="mt-10 w-[520px] max-w-full">
          <label className={LABEL} htmlFor="journal-memo">
            Memo
          </label>
          <textarea id="journal-memo" value={memo} onChange={(event) => setMemo(event.target.value)} className={`${FIELD_BASE_CLASSES} h-40 w-full resize-y rounded px-3 py-2 text-sm`} />
        </div>
        {error ? (
          <p ref={errorReference} className="mt-3 text-sm text-[var(--color-negative)]" role="alert">
            {error}
          </p>
        ) : null}
      </div>

      <Modal open={reversalDate !== null} onClose={() => setReversalDate(null)} title="Save and Reverse" size="sm">
        <p className="mb-3 text-sm">Saves this entry, then a second entry with every debit and credit swapped on the date below.</p>
        <InputField label="Reversal date" type="date" value={reversalDate ?? ""} onChange={(event) => setReversalDate(event.target.value)} />
        <DateNote note={reversalDateNote(reversalDate ?? "", date)} />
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
