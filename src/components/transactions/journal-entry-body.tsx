"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type ReactNode } from "react";

import type { JournalFormState } from "@/components/transactions/use-journal-form";
import { JournalLines } from "@/components/transactions/journal-lines";
import { FIELD_BASE_CLASSES } from "@/components/ui/field-styles";
import { InputField } from "@/components/ui/input-field";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast/toast-context";
import { accountNames, searchWords } from "@/lib/accounts/account-display";
import { savedMessage } from "@/lib/accounts/account-messages";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { useAllows } from "@/lib/companies/use-key-holder";
import { sendLedgerRequests } from "@/lib/gl-node/use-ledger-query";
import { projectChoices, type Project } from "@/lib/projects/projects";
import { blankLine, lineFixed, openAccounts, startingLines, withAccount, withoutZeroValueLines, type FormAccount } from "@/lib/transactions/journal-entry";
import { accountTitle } from "@/lib/transactions/transaction-rows";

const LABEL = "mb-1 block text-sm text-[var(--color-text-primary)]";
const PLAIN_BUTTON = "rounded-md border border-[var(--color-field-border)] px-3 py-1.5 text-sm text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]";
const RED_BUTTON = "rounded-md border border-[var(--color-negative)] px-3 py-1.5 text-sm text-[var(--color-negative)] hover:bg-[var(--color-action-passive-subtle-hover)]";

// *New account* and *New project*, opened from a line's *+ Add new*: their code waits for the click.
const AccountPanel = dynamic(() => import("@/components/accounts/account-panel").then((loaded) => loaded.AccountPanel), { ssr: false });
const ProjectPanel = dynamic(() => import("@/components/projects/project-panel").then((loaded) => loaded.ProjectPanel), { ssr: false });

/** A note under the date (a reversal dated before its entry, an entry from the bank): in the row's space below, so the fields beside it don't move. */
export function DateNote({ note, floating = false, tone = "warning" }: { note: string | null; floating?: boolean; tone?: "warning" | "plain" }) {
  if (!note) return null;
  const colour = tone === "warning" ? "text-[var(--color-warning-text)]" : "text-[var(--color-icon-secondary)]";
  return <p className={`mt-1 text-xs ${colour} ${floating ? "absolute left-0 top-full w-max" : ""}`}>{note}</p>;
}

type JournalEntryBodyProperties = {
  state: JournalFormState;
  accounts: readonly FormAccount[];
  /** The accounts are in: *+ Add new* can open its panel. */
  accountsReady: boolean;
  accountsError: unknown;
  onAccountsChanged: () => void;
  /** The company's projects (docs/parity/projects.md), asked with the accounts; null until they're in. */
  projects: readonly Project[] | null;
  /** Why an address's entry can't be, above the fields. */
  notice?: string | null;
  /** Under the date: a reversal's (warning) or an entry from the bank's (plain). */
  dateNote?: { text: string | null; tone: "warning" | "plain" };
  /** The date can't change (an entry from the bank). */
  dateLocked?: boolean;
  /** The entry has lines in several currencies: each line shows its own, with no *Currency* above. */
  severalCurrencies?: boolean;
  /** Said above the lines. */
  linesNote?: ReactNode;
  /** After the lines' buttons: *Save and Reverse* for a new entry. */
  lineActions?: ReactNode;
  /** Beside what saving said: an edit's *Show the latest*. */
  errorAction?: ReactNode;
};

/**
 * The Journal Entry form's fields (docs/parity/transactions.md, 6b;
 * docs/parity/editing.md, part 2): *Journal date*, *Journal no.*, *Payee*
 * and *Currency*, the lines, their buttons, the *Memo*, and what saving
 * said. A line's *+ Add new* opens the New account panel; its project's,
 * the New project panel.
 */
export function JournalEntryBody({ state, accounts, accountsReady, accountsError, onAccountsChanged, projects, notice = null, dateNote, dateLocked = false, severalCurrencies = false, linesNote = null, lineActions = null, errorAction = null }: JournalEntryBodyProperties) {
  const { toast } = useToast();
  const { active } = useCompanies();
  const allows = useAllows();
  // A line's *+ Add new* (docs/parity/transactions.md): the line, and the name typed in its picker.
  const [adding, setAdding] = useState<{ lineKey: string; name: string } | null>(null);
  // Accounts opened from a line, until the list of accounts has them.
  const [added, setAdded] = useState<readonly string[]>([]);
  // The same for a line's project, and the projects added from here.
  const [addingProject, setAddingProject] = useState<{ lineKey: string; name: string } | null>(null);
  const [addedProjects, setAddedProjects] = useState<readonly Project[]>([]);
  const { form, set, currencies, error } = state;
  // Saving is in the footer and the message under the memo: bring it into view.
  const errorReference = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error) errorReference.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [error]);
  const names = accountNames(accounts);
  const listedNames = openAccounts(accounts).map((account) => account.name);
  const accountOptions = [...listedNames, ...added.filter((name) => !listedNames.includes(name))].map((name) => ({ value: name, label: accountTitle(name, names), keywords: searchWords(name) }));
  // Several currencies: each line picks from the accounts' and the entry's own.
  // The *Project* column, once the company has a project a line can be given or already has.
  const knownProjects = projects === null ? null : [...projects, ...addedProjects.filter((addedProject) => !projects.some((project) => project.identifier === addedProject.identifier))];
  const choices = knownProjects === null ? [] : projectChoices(knownProjects, form.lines.map((line) => line.project));
  const projectOptions = choices.length > 0 ? choices : null;
  const lineCurrencies = severalCurrencies ? [...new Set([...currencies, ...form.lines.map((line) => line.currency).filter((code) => code !== "")])] : null;

  return (
    <div className="px-6 pb-8 pt-5">
      {notice ? (
        <p role="alert" className="mb-4 text-sm text-[var(--color-negative)]">
          {notice}
        </p>
      ) : null}
      <div className="flex flex-wrap items-end gap-4 pb-6">
        <div className="relative w-[200px]">
          <InputField label="Journal date" type="date" value={form.date} disabled={dateLocked} onChange={(event) => set.date(event.target.value)} />
          <DateNote note={dateNote?.text ?? null} tone={dateNote?.tone} floating />
        </div>
        <div className="w-[260px]">
          <InputField label="Journal no." value={form.reference} onChange={(event) => set.reference(event.target.value)} />
        </div>
        <div className="w-[260px]">
          <InputField label="Payee" value={form.payee} onChange={(event) => set.payee(event.target.value)} />
        </div>
        {severalCurrencies ? null : (
          <div className="w-[160px]">
            <Select label="Currency" value={form.currency} onChange={set.currency} options={currencies.map((code) => ({ value: code, label: code }))} placeholder="" allowCustomValue emptyMessage={null} />
          </div>
        )}
      </div>

      {accountsError !== null ? (
        <p role="alert" className="mb-4 text-sm text-[var(--color-negative)]">
          {connectionErrorMessage(accountsError, active?.nodeUrl ?? "")}
        </p>
      ) : null}
      {linesNote}
      <JournalLines
        lines={form.lines}
        onChange={set.lines}
        accountOptions={accountOptions}
        currency={form.currency}
        lineCurrencies={lineCurrencies}
        onAddAccount={allows("openAccount") && accountsReady ? (lineKey, name) => setAdding({ lineKey, name }) : undefined}
        projectOptions={projectOptions}
        onAddProject={allows("writeRecord") ? (lineKey, name) => setAddingProject({ lineKey, name }) : undefined}
      />
      {addingProject && knownProjects ? (
        <ProjectPanel
          project={null}
          name={addingProject.name}
          projects={knownProjects}
          send={async (operation, variables) => {
            if (!active) throw new Error("No company is open.");
            await sendLedgerRequests(active, [{ operation, variables }], new AbortController().signal);
          }}
          describe={(problem) => connectionErrorMessage(problem, active?.nodeUrl ?? "")}
          onClose={() => setAddingProject(null)}
          onSaved={(message, saved) => {
            set.lines((current) => current.map((line) => (line.key === addingProject.lineKey ? { ...line, project: saved.identifier } : line)));
            setAddedProjects((current) => [...current, saved]);
            setAddingProject(null);
            toast({ variant: "success", title: message });
            onAccountsChanged();
          }}
        />
      ) : null}
      {adding && accountsReady ? (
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
            set.lines((current) => current.map((line) => (line.key === adding.lineKey ? withAccount(line, fullName) : line)));
            setAdded((current) => [...current, fullName]);
            setAdding(null);
            toast({ variant: "success", title: savedMessage(shown, true) });
            onAccountsChanged();
          }}
        />
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" className={PLAIN_BUTTON} onClick={() => set.lines([...form.lines, blankLine(), blankLine()])}>
          Add lines
        </button>
        {/* A line that can't change stays (an edit's total price or bank line). */}
        <button type="button" className={PLAIN_BUTTON} onClick={() => set.lines([...form.lines.filter(lineFixed), ...startingLines()])}>
          Clear all lines
        </button>
        <button type="button" className={RED_BUTTON} onClick={() => set.lines(withoutZeroValueLines(form.lines))}>
          Clear 0 Value Lines
        </button>
        {lineActions}
      </div>

      <div className="mt-10 w-[520px] max-w-full">
        <label className={LABEL} htmlFor="journal-memo">
          Memo
        </label>
        <textarea id="journal-memo" value={form.memo} onChange={(event) => set.memo(event.target.value)} className={`${FIELD_BASE_CLASSES} h-40 w-full resize-y rounded px-3 py-2 text-sm`} />
      </div>
      {error ? (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <p ref={errorReference} className="text-sm text-[var(--color-negative)]" role="alert">
            {error}
          </p>
          {errorAction}
        </div>
      ) : null}
    </div>
  );
}
