"use client";

import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { FullScreenForm } from "@/components/transactions/full-screen-form";
import { TransactionDocument } from "@/graphql/generated/ledger/transactions";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { useLedgerQuery } from "@/lib/gl-node/use-ledger-query";
import { reversalForm, reversibility } from "@/lib/transactions/reverse-entry";
import { isTxid, NOT_IN_BOOKS } from "@/lib/transactions/transaction-rows";

const CANNOT_REVERSE = "This transaction can't be reversed here.";

/** The form's frame while its code or its entry loads. */
function Loading() {
  const router = useRouter();
  return (
    <FullScreenForm title="Journal Entry" onClose={() => router.back()} footer={null}>
      <p role="status" className="px-6 pt-5 text-sm">
        Loading…
      </p>
    </FullScreenForm>
  );
}

// The forms come after the page, as one chunk (journal-entry-forms.ts): the page stays small, and
// editing (docs/parity/editing.md, part 2) adds nothing to it.
const JournalEntryForm = dynamic(() => import("@/components/transactions/journal-entry-forms").then((loaded) => loaded.JournalEntryForm), { ssr: false, loading: Loading });
const JournalEntryEdit = dynamic(() => import("@/components/transactions/journal-entry-forms").then((loaded) => loaded.JournalEntryEdit), { ssr: false, loading: Loading });

/** The entry `?reverse=` names, asked of gl-node, then the form filled with its opposite (docs/parity/transactions.md, *One transaction*). */
function ReversalOf({ txid }: { txid: string }) {
  const { active } = useCompanies();
  const answer = useLedgerQuery(TransactionDocument, { txid });
  if (answer.error !== null) return <JournalEntryForm notice={connectionErrorMessage(answer.error, active?.nodeUrl ?? "")} />;
  if (answer.data === null) return <Loading />;
  const entry = answer.data.transaction;
  if (entry === null) return <JournalEntryForm notice={NOT_IN_BOOKS} />;
  if (reversibility(entry) !== "reversible") return <JournalEntryForm notice={CANNOT_REVERSE} />;
  return <JournalEntryForm reversal={reversalForm(entry)} />;
}

/** The Journal Entry page: a new entry; with `?reverse=<txid>` the opposite of a saved one; with `?edit=<txid>` a saved one to change. */
export function JournalEntryStart() {
  // useSearchParams needs a boundary in a static export.
  return (
    <Suspense fallback={null}>
      <JournalEntryChoice />
    </Suspense>
  );
}

function JournalEntryChoice() {
  const parameters = useSearchParams();
  const edit = parameters.get("edit");
  const reverse = parameters.get("reverse");
  if (edit !== null) return isTxid(edit) ? <JournalEntryEdit key={edit} txid={edit} /> : <JournalEntryForm notice={NOT_IN_BOOKS} />;
  if (reverse === null) return <JournalEntryForm />;
  if (!isTxid(reverse)) return <JournalEntryForm notice={NOT_IN_BOOKS} />;
  // Keyed by the entry: another one starts its own form.
  return <ReversalOf key={reverse} txid={reverse} />;
}
