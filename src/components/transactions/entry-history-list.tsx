"use client";

import { ChevronLeft } from "lucide-react";

import { EntryDetails } from "@/components/transactions/entry-details";
import { TransactionVersionDocument } from "@/graphql/generated/ledger/entry-history";
import type { AccountNames } from "@/lib/accounts/account-display";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useLedgerQuery } from "@/lib/gl-node/use-ledger-query";
import type { Project } from "@/lib/projects/projects";
import type { EntryVersion, HistoryLine } from "@/lib/transactions/entry-history";
import { NOT_IN_BOOKS } from "@/lib/transactions/transaction-rows";

/** *History*, newest first (docs/parity/editing.md, part 1): each line opens that version, read-only. */
export function HistoryList({ lines, onOpen }: { lines: readonly HistoryLine[]; onOpen: (line: HistoryLine) => void }) {
  return (
    <section aria-labelledby="entry-history" className="mt-6 border-t border-[var(--color-divider-tertiary)] pt-4">
      <h3 id="entry-history" className="mb-2 text-sm font-semibold text-[var(--color-text-global)]">
        History
      </h3>
      <ul className="flex flex-col gap-1.5 text-sm">
        {lines.map((line) => (
          <li key={line.key}>
            <button type="button" onClick={() => onOpen(line)} className="text-left text-[var(--color-link-text)] hover:underline">
              {line.text}
            </button>
            {line.note ? <span className="block text-xs text-[var(--color-icon-secondary)]">{line.note}</span> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A version past the latest 100 the history gives, asked of gl-node by its txid. */
function VersionFromNode({ txid, names, projects, nodeUrl }: { txid: string; names: AccountNames; projects: readonly Project[] | null; nodeUrl: string }) {
  const answer = useLedgerQuery(TransactionVersionDocument, { txid });
  if (answer.error !== null) {
    return (
      <p role="alert" className="text-sm text-[var(--color-negative)]">
        {connectionErrorMessage(answer.error, nodeUrl)}
      </p>
    );
  }
  if (answer.data === null) return <p role="status">Loading…</p>;
  if (answer.data.transaction === null) return <p className="text-sm text-[var(--color-text-primary)]">{NOT_IN_BOOKS}</p>;
  return <EntryDetails entry={answer.data.transaction} names={names} projects={projects} />;
}

/** One version from the history, read-only, under the line that opened it, with the way back. */
export function VersionView({ line, versions, names, projects, nodeUrl, onBack }: { line: HistoryLine; versions: readonly EntryVersion[]; names: AccountNames; projects: readonly Project[] | null; nodeUrl: string; onBack: () => void }) {
  const version = versions.find((each) => each.txid === line.txid) ?? null;
  return (
    <>
      <button type="button" onClick={onBack} className="mb-3 inline-flex items-center gap-1 text-sm text-[var(--color-link-text)] hover:underline">
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        Back to the transaction
      </button>
      <p className="mb-1 text-sm font-semibold text-[var(--color-text-global)]">{line.text}</p>
      {line.note ? <p className="mb-3 text-xs text-[var(--color-icon-secondary)]">{line.note}</p> : <div className="mb-3" />}
      {version ? <EntryDetails entry={version} names={names} projects={projects} /> : <VersionFromNode txid={line.txid} names={names} projects={projects} nodeUrl={nodeUrl} />}
    </>
  );
}
