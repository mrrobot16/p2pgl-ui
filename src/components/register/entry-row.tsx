"use client";

import { Plus } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";

import { useEntrySave } from "@/components/register/use-entry-save";
import { AmountField, SplitLinesTable } from "@/components/transactions/split-lines-table";
import { Button } from "@/components/ui/button";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { InputField } from "@/components/ui/input-field";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast/toast-context";
import { JournalEntryAccountsDocument } from "@/graphql/generated/ledger/journal-entry";
import { RegisterBankImportsDocument } from "@/graphql/generated/ledger/register-entry";
import type { RegisterQuery } from "@/graphql/generated/ledger/register";
import { useEscape } from "@/hooks/use-escape";
import { savedMessage } from "@/lib/accounts/account-messages";
import { inboxCategories } from "@/lib/banking/inbox-categories";
import { optionsWithChosen, rowCategories } from "@/lib/banking/row-categories";
import { MOST_SPLIT_LINES, splitTotals, splitTyped, startingSplitLines, withAddedLine, type SplitLine } from "@/lib/banking/split";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { useAllows } from "@/lib/companies/use-key-holder";
import { sendLedgerRequests, useLedgerQuery } from "@/lib/gl-node/use-ledger-query";
import { formatAmount } from "@/lib/money/format-amount";
import { accountForPayee, checkEntryRow, knownPayees, mayPostTo, nextCheckNumber, ownAmount, rowCurrencies, typeColumn } from "@/lib/register/entry-row";
import { entryTypeLabel, type RegisterEntryType } from "@/lib/register/entry-types";
import { isIsoDate, todayIsoDate } from "@/lib/reports/dates";
import { REFERENCE_MAXIMUM_LENGTH, nextReference } from "@/lib/transactions/entry-metadata";

// *New account*, opened from *+ Add new*: its code waits for the click.
const AccountPanel = dynamic(() => import("@/components/accounts/account-panel").then((loaded) => loaded.AccountPanel), { ssr: false });

const BANK_NOTE = "This account imports from your bank. When the bank brings this transaction in, exclude it there so it isn't counted twice.";
const FIELD_CELL = "px-0.5 pb-1 pt-3.5 align-top";
const LINK = "text-xs text-[var(--color-link-text)] hover:underline";

/** What the screen can ask an open row. */
export type EntryRowHandle = {
  /** Whether the row may go: nothing typed, or the person says to discard it; never while it's saving. */
  mayDiscard: () => Promise<boolean>;
};

type EntryRowProperties = {
  type: RegisterEntryType;
  /** The register's account. */
  account: string;
  /** The two amount columns' headings. */
  columns: readonly [string, string];
  /** The rows on screen, newest first: payees, their accounts and the last check number come from them. */
  rows: RegisterQuery["registerPage"]["rows"];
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
  const allows = useAllows();
  const accountsAnswer = useLedgerQuery(JournalEntryAccountsDocument, {});
  const accounts = accountsAnswer.data?.accounts ?? [];
  // Refused where the node doesn't hold the company's banks: no note then.
  const imports = useLedgerQuery(RegisterBankImportsDocument, {});
  const importsFromBank = imports.data?.connectedBanks.some((bank) => bank.accounts.some((each) => each.ledgerAccount === ownAccount)) ?? false;

  const [date, setDate] = useState(todayIsoDate);
  // null until typed: the next check number, or blank.
  const [typedReference, setTypedReference] = useState<string | null>(null);
  const [savedCheck, setSavedCheck] = useState("");
  const [payee, setPayee] = useState("");
  // null until chosen: the account last used for the payee.
  const [chosenAccount, setChosenAccount] = useState<string | null>(null);
  const [memo, setMemo] = useState("");
  const [amount, setAmount] = useState("");
  const [typedColumn, setTypedColumn] = useState<0 | 1>(0);
  const [chosenCurrency, setChosenCurrency] = useState("");
  const [lines, setLines] = useState<SplitLine[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState<{ name: string; choose: (account: string) => void } | null>(null);
  const saveEntry = useEntrySave(accounts, ownAccount, accountsAnswer.retry);

  const dateReference = useRef<HTMLInputElement>(null);
  useEffect(() => dateReference.current?.focus(), []);
  useEscape(true, () => void close());

  const reference = typedReference ?? (type === "check" ? nextReference(savedCheck) || nextCheckNumber(rows) : "");
  const categories = inboxCategories(accounts, ownAccount).filter((category) => mayPostTo(type, category.value, ownAccount));
  const options = rowCategories(categories, isIsoDate(date) ? date : todayIsoDate(), allows("openAccountEarlier"));
  const suggested = accountForPayee(payee, rows, options.filter((option) => !option.disabled).map((option) => option.value));
  // One chosen before the type changed may not be one a transfer can use.
  const account = chosenAccount === null ? suggested : mayPostTo(type, chosenAccount, ownAccount) ? chosenAccount : "";
  const column = typeColumn(type) ?? typedColumn;
  const currencies = rowCurrencies(accounts, ownAccount);
  const currency = chosenCurrency || currencies[0] || "";
  const splitLines = type === "transfer" ? null : lines;
  const total = ownAmount({ amount, column, currency });
  const difference = splitLines === null ? "0" : splitTotals(splitLines, total).difference;
  const addAccount = allows("openAccount") && accountsAnswer.data ? (name: string, choose: (fullName: string) => void) => setAdding({ name, choose }) : undefined;

  async function mayDiscard(): Promise<boolean> {
    if (saving) return false;
    const typed = typedReference !== null || payee !== "" || Boolean(chosenAccount) || memo !== "" || amount !== "" || (lines !== null && splitTyped(lines, ""));
    return !typed || (await requestConfirmation({ title: "Discard this transaction?", message: "What you typed won't be kept.", cancelLabel: "Keep editing", confirmLabel: "Discard" }));
  }
  useImperativeHandle(handle, () => ({ mayDiscard }));

  async function close() {
    if (await mayDiscard()) onClose();
  }

  async function save() {
    const checked = checkEntryRow({ type, date, reference, payee, account, memo, amount, column, currency, lines: splitLines }, ownAccount);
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
    if (type === "check") setSavedCheck(reference);
    setTypedReference(null);
    setPayee("");
    setChosenAccount(null);
    setMemo("");
    setAmount("");
    setLines(null);
    onSaved();
    dateReference.current?.focus();
  }

  const amountCell = (index: 0 | 1) => (
    <td className={FIELD_CELL}>
      <AmountField
        value={column === index ? amount : ""}
        label={columns[index]}
        disabled={typeColumn(type) !== null && column !== index}
        onChange={(next) => {
          setAmount(next);
          setTypedColumn(index);
        }}
      />
    </td>
  );

  return (
    <>
      <tr className="border-t-[3px] border-[var(--color-form-row-border)] bg-[var(--color-form-row-background)]">
        <td className={FIELD_CELL}>
          <InputField ref={dateReference} type="date" aria-label="Date" value={date} onChange={(event) => setDate(event.target.value)} className="!px-1.5" />
          {currencies.length > 1 ? (
            <Select value={currency} onChange={setChosenCurrency} options={currencies.map((code) => ({ value: code, label: code }))} placeholder="" allowCustomValue={false} className="mt-1" inputAttributes={{ "aria-label": "Currency" }} />
          ) : null}
        </td>
        <td className={FIELD_CELL}>
          <InputField aria-label="Ref No." placeholder="Ref No." value={reference} maxLength={REFERENCE_MAXIMUM_LENGTH} onChange={(event) => setTypedReference(event.target.value)} />
          <InputField aria-label="Type" value={entryTypeLabel(type)} disabled readOnly className="mt-1" />
        </td>
        <td className={FIELD_CELL}>
          <Select
            value={payee}
            onChange={(next) => {
              setPayee(next);
              if (chosenAccount === "") setChosenAccount(null);
            }}
            options={knownPayees(rows).map((name) => ({ value: name, label: name }))}
            placeholder="Payee"
            emptyMessage={null}
            inputAttributes={{ "aria-label": "Payee" }}
          />
          {splitLines === null ? (
            <Select
              value={account}
              onChange={setChosenAccount}
              options={optionsWithChosen(options, account)}
              placeholder="Account"
              allowCustomValue={false}
              clearable
              onAddNew={addAccount ? (name) => addAccount(name, setChosenAccount) : undefined}
              className="mt-1"
              inputAttributes={{ "aria-label": "Account" }}
            />
          ) : null}
          {type === "transfer" ? null : (
            <button type="button" className={`mt-1 ${LINK}`} onClick={() => setLines(splitLines === null ? startingSplitLines(account) : null)}>
              {splitLines === null ? "Split into multiple accounts" : "Use a single account instead"}
            </button>
          )}
        </td>
        <td className={FIELD_CELL}>
          <InputField aria-label="Memo" placeholder="Memo" value={memo} onChange={(event) => setMemo(event.target.value)} />
        </td>
        {amountCell(0)}
        {amountCell(1)}
        <td />
      </tr>
      <tr className="border-b border-[var(--color-form-row-border)] bg-[var(--color-form-row-background)]">
        <td colSpan={7} className="px-3.5 pb-3.5 pt-1">
          {splitLines !== null ? (
            <div className="mb-3 rounded border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-3">
              <SplitLinesTable lines={splitLines} onLines={(change) => setLines((current) => (current === null ? null : change(current)))} total={total} options={options} onAddAccount={addAccount} />
              <div className="mt-3 flex items-center justify-between gap-4">
                <Button variant="secondary" iconLeft={Plus} disabled={splitLines.length >= MOST_SPLIT_LINES} onClick={() => setLines(withAddedLine(splitLines, total))} className="!rounded-md">
                  Add lines
                </Button>
                <p className="flex gap-6 text-sm font-medium tabular-nums text-[var(--color-text-global)]">
                  Difference
                  <span className={difference === "0" ? undefined : "text-[var(--color-negative)]"}>{formatAmount({ number: difference, currency })}</span>
                </p>
              </div>
            </div>
          ) : null}
          <div className="flex items-center justify-between gap-6">
            <div className="text-sm">
              {importsFromBank ? <p className="text-[var(--color-text-primary)]">{BANK_NOTE}</p> : null}
              {error !== null || accountsAnswer.error !== null ? (
                <p role="alert" className="text-[var(--color-negative)]">
                  {error ?? connectionErrorMessage(accountsAnswer.error, active?.nodeUrl ?? "")}
                </p>
              ) : null}
            </div>
            <div className="flex shrink-0 gap-2">
              <Button variant="secondary" disabled={saving} onClick={() => void close()}>
                Cancel
              </Button>
              <Button variant="primary" disabled={saving || accountsAnswer.data === null} onClick={() => void save()}>
                {saving ? "Saving..." : "Save"}
              </Button>
            </div>
          </div>
          {adding && accountsAnswer.data ? (
            <AccountPanel
              mode={{ kind: "new", name: adding.name, type: type === "transfer" ? "bank" : column === 1 ? "income" : "expenses", asOf: isIsoDate(date) ? date : undefined }}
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
                accountsAnswer.retry();
              }}
            />
          ) : null}
        </td>
      </tr>
    </>
  );
}
