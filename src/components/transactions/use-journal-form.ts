"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { useOpenEarlier } from "@/components/banking/use-open-earlier";
import type { TransactionInput } from "@/graphql/generated/ledger/journal-entry";
import { openEarlierQuestion } from "@/lib/banking/open-earlier";
import { useAllows } from "@/lib/companies/use-key-holder";
import { documentLoadedAt, openedOn } from "@/lib/navigation/first-page";
import { rememberedAddress } from "@/lib/navigation/remembered-addresses";
import { lateEntryAccounts } from "@/lib/register/entry-row";
import { balancingFill, checkEntry, currencyChoices, type FormAccount, type JournalForm, type JournalLine } from "@/lib/transactions/journal-entry";

const LIST_PATH = "/app/transactions";

/**
 * Back where the form came from, only to a page of the app: a tab that
 * opened on the form has none behind it (docs/parity/transactions.md), so
 * it goes to the Transactions list as this tab last left it
 * (docs/parity/app-shell.md); a tab *Copy* opened closes.
 */
export function useLeaveForm(): () => void {
  const router = useRouter();
  return () => {
    if (window.opener) window.close();
    else {
      const loadedAt = documentLoadedAt();
      if (loadedAt === null || openedOn(loadedAt, window.location.pathname)) router.push(rememberedAddress(LIST_PATH));
      else router.back();
    }
  };
}

type JournalFormOptions = {
  /** What the form opens with; its *Currency* is the accounts' most used when "". */
  initial: JournalForm;
  accounts: readonly FormAccount[];
  /** An account was opened earlier, or a new one added: the accounts are read again. */
  onAccountsChanged: () => void;
};

/**
 * The Journal Entry form's fields and what saving checks first, shared by
 * a new entry and an edit (docs/parity/editing.md, part 2): the one missing
 * amount filled in, the entry checked, and an account that opens after
 * its date opened earlier (docs/parity/transactions.md).
 */
export function useJournalForm({ initial, accounts, onAccountsChanged }: JournalFormOptions) {
  const allows = useAllows();
  const openEarlier = useOpenEarlier(onAccountsChanged);
  const [date, setDate] = useState(initial.date);
  const [reference, setReference] = useState(initial.reference);
  const [payee, setPayee] = useState(initial.payee);
  const [chosenCurrency, setCurrency] = useState(initial.currency);
  const [lines, setLines] = useState<JournalLine[]>(() => [...initial.lines]);
  const [memo, setMemo] = useState(initial.memo);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const currencies = currencyChoices(accounts);
  const currency = chosenCurrency || currencies[0] || "";
  const form: JournalForm = { date, reference, payee, currency, memo, lines };

  /** Puts `next` in every field, as when the form opens with it. */
  function fill(next: JournalForm) {
    setDate(next.date);
    setReference(next.reference);
    setPayee(next.payee);
    setCurrency(next.currency);
    setLines([...next.lines]);
    setMemo(next.memo);
    setError(null);
  }

  /** The one missing amount, filled in on Save: true when it was, so the person checks it and saves again. */
  function filledIn(): boolean {
    const filled = balancingFill(lines, currency);
    if (filled === null) return false;
    setLines(filled.lines);
    setError(filled.message);
    return true;
  }

  /** The entry to send, or null with what's wrong said (or the person cancelled opening an account earlier). */
  async function checked(): Promise<TransactionInput | null> {
    if (filledIn()) return null;
    const check = checkEntry(form, accounts);
    if (!check.ok) {
      setError(check.error);
      return null;
    }
    // Opened from the entry's date, which covers a reversal on a later one too.
    const late = lateEntryAccounts(check.input, accounts, null);
    if (late.length > 0) {
      if (!allows("openAccountEarlier")) {
        setError(openEarlierQuestion(late, check.input.date, check.input.date).message);
        return null;
      }
      setError(null);
      if (!(await openEarlier(late, check.input.date, check.input.date))) return null;
    }
    setError(null);
    return check.input;
  }

  return {
    form,
    currencies,
    set: { date: setDate, reference: setReference, payee: setPayee, currency: setCurrency, lines: setLines, memo: setMemo },
    fill,
    filledIn,
    checked,
    saving,
    setSaving,
    error,
    setError
  };
}

export type JournalFormState = ReturnType<typeof useJournalForm>;
