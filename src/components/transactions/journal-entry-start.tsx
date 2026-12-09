"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { FullScreenForm } from "@/components/transactions/full-screen-form";
import { JournalEntryForm } from "@/components/transactions/journal-entry-form";
import { TransactionDocument } from "@/graphql/generated/ledger/transactions";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { useLedgerQuery } from "@/lib/gl-node/use-ledger-query";
import { reversalForm, reversibility } from "@/lib/transactions/reverse-entry";
import { isTxid, NOT_IN_BOOKS } from "@/lib/transactions/transaction-rows";

const CANNOT_REVERSE = "This transaction can't be reversed here.";

/** The entry `?reverse=` names, asked of gl-node, then the form filled with its opposite (docs/parity/transactions.md, *One transaction*). */
function ReversalOf({ txid }: { txid: string }) {
  const router = useRouter();
  const { active } = useCompanies();
  const answer = useLedgerQuery(TransactionDocument, { txid });
  if (answer.error !== null) return <JournalEntryForm notice={connectionErrorMessage(answer.error, active?.nodeUrl ?? "")} />;
  if (answer.data === null) {
    return (
      <FullScreenForm title="Journal Entry" onClose={() => router.back()} footer={null}>
        <p role="status" className="px-6 pt-5 text-sm">
          Loading…
        </p>
      </FullScreenForm>
    );
  }
  const entry = answer.data.transaction;
  if (entry === null) return <JournalEntryForm notice={NOT_IN_BOOKS} />;
  if (reversibility(entry) !== "reversible") return <JournalEntryForm notice={CANNOT_REVERSE} />;
  return <JournalEntryForm reversal={reversalForm(entry)} />;
}

/** The Journal Entry page: a new entry, or with `?reverse=<txid>` the opposite of a saved one. */
export function JournalEntryStart() {
  // useSearchParams needs a boundary in a static export.
  return (
    <Suspense fallback={null}>
      <JournalEntryChoice />
    </Suspense>
  );
}

function JournalEntryChoice() {
  const reverse = useSearchParams().get("reverse");
  if (reverse === null) return <JournalEntryForm />;
  if (!isTxid(reverse)) return <JournalEntryForm notice={NOT_IN_BOOKS} />;
  // Keyed by the entry: another one starts its own form.
  return <ReversalOf key={reverse} txid={reverse} />;
}
