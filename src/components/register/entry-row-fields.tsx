"use client";

import { Plus } from "lucide-react";
import dynamic from "next/dynamic";
import { useState, type ReactNode, type Ref } from "react";

import { useProjectPicker } from "@/components/projects/use-project-picker";
import { useRegisterColumns } from "@/components/register/register-columns";
import { AmountField, SplitLinesTable } from "@/components/transactions/split-lines-table";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/input-field";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast/toast-context";
import type { RegisterQuery } from "@/graphql/generated/ledger/register";
import { savedMessage } from "@/lib/accounts/account-messages";
import { inboxCategories } from "@/lib/banking/inbox-categories";
import { optionsWithChosen, rowCategories } from "@/lib/banking/row-categories";
import { MOST_SPLIT_LINES, splitTotals, splitTyped, startingSplitLines, withAddedLine, type SplitLine } from "@/lib/banking/split";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { useAllows } from "@/lib/companies/use-key-holder";
import { sendLedgerRequests } from "@/lib/gl-node/use-ledger-query";
import { formatAmount } from "@/lib/money/format-amount";
import { PROJECT_HINT, projectChoices, takesProject, type Project } from "@/lib/projects/projects";
import { accountForPayee, knownPayees, mayPostTo, nextCheckNumber, ownAmount, rowCurrencies, typeColumn, type EntryAccount, type EntryRowForm, type RowType } from "@/lib/register/entry-row";
import { isIsoDate, todayIsoDate } from "@/lib/reports/dates";
import { REFERENCE_MAXIMUM_LENGTH, nextReference } from "@/lib/transactions/entry-metadata";

// *New account*, opened from *+ Add new*: its code waits for the click.
const AccountPanel = dynamic(() => import("@/components/accounts/account-panel").then((loaded) => loaded.AccountPanel), { ssr: false });

const FIELD_CELL = "px-0.5 pb-1 pt-3.5 align-top";
const LINK = "text-xs text-[var(--color-link-text)] hover:underline";

/** What the screen can ask an open row, to add one or edit one. */
export type EntryRowHandle = {
  /** Whether the row may go: nothing typed, or the person says to discard it; never while it's saving. */
  mayDiscard: () => Promise<boolean>;
};

export type ScreenRows = RegisterQuery["registerPage"]["rows"];

type FieldsOptions = {
  type: RowType;
  /** The register's account. */
  ownAccount: string;
  /** The rows on screen, newest first: payees, their accounts and the last check number come from them. */
  rows: ScreenRows;
  accounts: readonly EntryAccount[];
  /** An entry being edited, as the row shows it; a new one starts empty, today. */
  start?: EntryRowForm;
};

/**
 * The register row's fields (docs/parity/register.md, *Entering
 * transactions*): what's typed, and what follows from it (the next check
 * number, the payee's last account, the split's difference).
 */
export function useEntryRowFields({ type, ownAccount, rows, accounts, start }: FieldsOptions) {
  const allows = useAllows();
  const [date, setDate] = useState(() => start?.date ?? todayIsoDate());
  // null until typed: the next check number, or blank.
  const [typedReference, setTypedReference] = useState<string | null>(start ? start.reference : null);
  const [savedCheck, setSavedCheck] = useState("");
  const [payee, setPayee] = useState(start?.payee ?? "");
  // null until chosen: the account last used for the payee.
  const [chosenAccount, setChosenAccount] = useState<string | null>(start && start.lines === null ? start.account : null);
  // The one account's line's project (docs/parity/projects.md, part 5); a split's lines have their own.
  const [chosenProject, setChosenProject] = useState(start?.project ?? "");
  const [memo, setMemo] = useState(start?.memo ?? "");
  const [amount, setAmount] = useState(start?.amount ?? "");
  const [typedColumn, setTypedColumn] = useState<0 | 1>(start?.column ?? 0);
  const [chosenCurrency, setChosenCurrency] = useState(start?.currency ?? "");
  const [lines, setLines] = useState<SplitLine[] | null>(start?.lines ? [...start.lines] : null);

  const reference = typedReference ?? (type === "check" ? nextReference(savedCheck) || nextCheckNumber(rows) : "");
  const categories = inboxCategories(accounts, ownAccount).filter((category) => mayPostTo(type, category.value, ownAccount));
  const options = rowCategories(categories, isIsoDate(date) ? date : todayIsoDate(), allows("openAccountEarlier"));
  const suggested = accountForPayee(payee, rows, options.filter((option) => !option.disabled).map((option) => option.value));
  // One chosen before the type changed may not be one a transfer can use.
  const account = chosenAccount === null ? suggested : mayPostTo(type, chosenAccount, ownAccount) ? chosenAccount : "";
  // A project stays only on an income or expense account, but one saved elsewhere, until the row changes it.
  const savedThere = start !== undefined && start.lines === null && start.project !== "" && account === start.account && chosenProject === start.project;
  const project = takesProject(account) || savedThere ? chosenProject : "";
  const column = typeColumn(type) ?? typedColumn;
  const currencies = rowCurrencies(accounts, ownAccount);
  const currency = chosenCurrency || currencies[0] || "";
  const splitLines = type === "transfer" ? null : lines;
  const form: EntryRowForm = { type, date, reference, payee, account, project, memo, amount, column, currency, lines: splitLines };
  const total = ownAmount({ amount, column, currency });

  return {
    form,
    options,
    payees: knownPayees(rows).map((name) => ({ value: name, label: name })),
    currencies,
    total,
    difference: splitLines === null ? "0" : splitTotals(splitLines, total).difference,
    /** Anything typed in a new row, which closing it would lose. */
    typed: typedReference !== null || payee !== "" || Boolean(chosenAccount) || chosenProject !== "" || memo !== "" || amount !== "" || (lines !== null && splitTyped(lines, "")),
    setDate,
    setTypedReference,
    setPayee: (next: string) => {
      setPayee(next);
      if (chosenAccount === "") setChosenAccount(null);
    },
    /** Another account: the project goes with it only to an income or expense account, as a journal entry's line. */
    setChosenAccount: (next: string) => {
      setChosenAccount(next);
      if (next !== "" && !takesProject(next)) setChosenProject("");
    },
    setChosenProject,
    setMemo,
    setAmount: (next: string, index: 0 | 1) => {
      setAmount(next);
      setTypedColumn(index);
    },
    setChosenCurrency,
    setLines,
    /** After a new one is saved: the next row, of the same type and date. */
    startNext: () => {
      if (type === "check") setSavedCheck(reference);
      setTypedReference(null);
      setPayee("");
      setChosenAccount(null);
      setChosenProject("");
      setMemo("");
      setAmount("");
      setLines(null);
    }
  };
}

export type EntryRowFieldsState = ReturnType<typeof useEntryRowFields>;

/** What an edited entry's row can't change: a bank entry's date, and the bank's line's amount and account. */
export type RowLocks = { date: boolean; amount: boolean; account: boolean };

const UNLOCKED: RowLocks = { date: false, amount: false, account: false };

type EntryRowFieldsProperties = {
  fields: EntryRowFieldsState;
  accounts: readonly EntryAccount[];
  /** The company's projects, from the row's own request (docs/parity/projects.md, part 5); null until it's in. */
  projects: readonly Project[] | null;
  /** Ready to save: the accounts have come. */
  accountsReady: boolean;
  onAccountsChanged: () => void;
  /** The two amount columns' headings. */
  columns: readonly [string, string];
  /** *Type*, greyed. */
  typeLabel: string;
  locks?: RowLocks;
  dateReference?: Ref<HTMLInputElement>;
  /** Under the fields, on the left: notes and what saving said. */
  notes: ReactNode;
  /** On the right: the row's buttons. */
  buttons: ReactNode;
};

/** The row itself: its fields in the register's columns, then the split, the notes and the buttons. */
export function EntryRowFields({ fields, accounts, projects: listedProjects, accountsReady, onAccountsChanged, columns, typeLabel, locks = UNLOCKED, dateReference, notes, buttons }: EntryRowFieldsProperties) {
  const { toast } = useToast();
  const { active } = useCompanies();
  const allows = useAllows();
  const { columnCount, canDelete } = useRegisterColumns();
  const [adding, setAdding] = useState<{ name: string; choose: (account: string) => void } | null>(null);
  const { form, options, currencies, total, difference } = fields;
  const splitLines = form.lines;
  const picker = useProjectPicker(listedProjects, onAccountsChanged);
  // Offered once the company has a project to give, or the entry carries one.
  const projectOptions = picker.projects === null ? [] : projectChoices(picker.projects, splitLines === null ? [form.project] : splitLines.map((line) => line.project));
  const projectOpen = takesProject(form.account);
  const addAccount = allows("openAccount") && accountsReady ? (name: string, choose: (fullName: string) => void) => setAdding({ name, choose }) : undefined;

  const amountCell = (index: 0 | 1) => (
    <td className={FIELD_CELL}>
      <AmountField value={form.column === index ? form.amount : ""} label={columns[index]} disabled={locks.amount || (typeColumn(form.type) !== null && form.column !== index)} onChange={(next) => fields.setAmount(next, index)} />
    </td>
  );

  return (
    <>
      <tr className="border-t-[3px] border-[var(--color-form-row-border)] bg-[var(--color-form-row-background)]">
        {canDelete ? <td /> : null}
        <td className={FIELD_CELL}>
          <InputField ref={dateReference} type="date" aria-label="Date" value={form.date} disabled={locks.date} onChange={(event) => fields.setDate(event.target.value)} className="!px-1.5" />
          {currencies.length > 1 ? (
            <Select
              value={form.currency}
              onChange={fields.setChosenCurrency}
              options={currencies.map((code) => ({ value: code, label: code }))}
              placeholder=""
              allowCustomValue={false}
              disabled={locks.amount}
              className="mt-1"
              inputAttributes={{ "aria-label": "Currency" }}
            />
          ) : null}
        </td>
        <td className={FIELD_CELL}>
          <InputField aria-label="Ref No." placeholder="Ref No." value={form.reference} maxLength={REFERENCE_MAXIMUM_LENGTH} onChange={(event) => fields.setTypedReference(event.target.value)} />
          <InputField aria-label="Type" value={typeLabel} disabled readOnly className="mt-1" />
        </td>
        <td className={FIELD_CELL}>
          <Select value={form.payee} onChange={fields.setPayee} options={fields.payees} placeholder="Payee" emptyMessage={null} inputAttributes={{ "aria-label": "Payee" }} />
          {splitLines === null ? (
            <Select
              value={form.account}
              onChange={fields.setChosenAccount}
              options={optionsWithChosen(options, form.account)}
              placeholder="Account"
              allowCustomValue={false}
              clearable={!locks.account}
              disabled={locks.account}
              onAddNew={addAccount ? (name) => addAccount(name, fields.setChosenAccount) : undefined}
              className="mt-1"
              inputAttributes={{ "aria-label": "Account" }}
            />
          ) : null}
          {form.type === "transfer" || locks.account ? null : (
            <button type="button" className={`mt-1 ${LINK}`} onClick={() => fields.setLines(splitLines === null ? startingSplitLines(form.account, form.project) : null)}>
              {splitLines === null ? "Split into multiple accounts" : "Use a single account instead"}
            </button>
          )}
        </td>
        <td className={FIELD_CELL}>
          <InputField aria-label="Memo" placeholder="Memo" value={form.memo} onChange={(event) => fields.setMemo(event.target.value)} />
          {/* Under Memo as Account is under Payee: the one account's line's project. */}
          {splitLines === null && projectOptions.length > 0 ? (
            <div className="mt-1" title={projectOpen ? "Project" : PROJECT_HINT}>
              <Select
                value={form.project}
                onChange={fields.setChosenProject}
                options={projectOptions}
                placeholder="Project"
                allowCustomValue={false}
                clearable
                disabled={!projectOpen}
                onAddNew={picker.addProject && projectOpen ? (name) => picker.addProject?.(name, fields.setChosenProject) : undefined}
                inputAttributes={{ "aria-label": "Project" }}
              />
            </div>
          ) : null}
        </td>
        {amountCell(0)}
        {amountCell(1)}
        <td />
      </tr>
      <tr className="border-b border-[var(--color-form-row-border)] bg-[var(--color-form-row-background)]">
        <td colSpan={columnCount} className="px-3.5 pb-3.5 pt-1">
          {splitLines !== null ? (
            <div className="mb-3 rounded border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-3">
              <SplitLinesTable lines={splitLines} onLines={(change) => fields.setLines((current) => (current === null ? null : change(current)))} total={total} options={options} onAddAccount={addAccount} projectOptions={projectOptions.length > 0 ? projectOptions : null} onAddProject={picker.addProject} />
              <div className="mt-3 flex items-center justify-between gap-4">
                <Button variant="secondary" iconLeft={Plus} disabled={splitLines.length >= MOST_SPLIT_LINES} onClick={() => fields.setLines(withAddedLine(splitLines, total))} className="!rounded-md">
                  Add lines
                </Button>
                <p className="flex gap-6 text-sm font-medium tabular-nums text-[var(--color-text-global)]">
                  Difference
                  <span className={difference === "0" ? undefined : "text-[var(--color-negative)]"}>{formatAmount({ number: difference, currency: form.currency })}</span>
                </p>
              </div>
            </div>
          ) : null}
          <div className="flex items-center justify-between gap-6">
            <div className="text-sm">{notes}</div>
            <div className="flex shrink-0 gap-2">{buttons}</div>
          </div>
          {adding && accountsReady ? (
            <AccountPanel
              mode={{ kind: "new", name: adding.name, type: form.type === "transfer" ? "bank" : form.column === 1 ? "income" : "expenses", asOf: isIsoDate(form.date) ? form.date : undefined }}
              accounts={accounts}
              ask={async (operation, variables) => {
                if (!active) throw new Error("No company is open.");
                const [result] = await sendLedgerRequests(active, [{ operation, variables }], new AbortController().signal);
                return result;
              }}
              describe={(problem) => connectionErrorMessage(problem, active?.nodeUrl ?? "")}
              onClose={() => setAdding(null)}
              onSaved={(fullName, _created, shown) => {
                adding.choose(fullName);
                setAdding(null);
                toast({ variant: "success", title: savedMessage(shown, true) });
                onAccountsChanged();
              }}
            />
          ) : null}
          {picker.panel}
        </td>
      </tr>
    </>
  );
}
