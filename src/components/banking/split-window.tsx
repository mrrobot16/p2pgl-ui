"use client";

import { Plus, X } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";

import type { AddProject } from "@/components/projects/use-project-picker";
import { useSplitPost, type SplitPostOptions } from "@/components/banking/use-split-post";
import { SplitLinesTable } from "@/components/transactions/split-lines-table";
import { Button } from "@/components/ui/button";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { InputField } from "@/components/ui/input-field";
import { useBodyScrollLock } from "@/hooks/use-body-scroll-lock";
import { useEscape } from "@/hooks/use-escape";
import { useFocusTrap } from "@/hooks/use-focus-trap";
import { spentAndReceived, type InboxDraft } from "@/lib/banking/inbox";
import { rowCategories } from "@/lib/banking/row-categories";
import { MOST_SPLIT_LINES, splitReady, splitTotals, splitTyped, startingSplitLines, withAddedLine, type SplitLine } from "@/lib/banking/split";
import { formatAmount } from "@/lib/money/format-amount";
import { projectChoices, takesProject, type Project } from "@/lib/projects/projects";
import { formatShortDate } from "@/lib/reports/dates";

function Summary({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium uppercase text-[var(--color-text-primary)]">{label}</p>
      <p className="mt-1 break-words text-2xl text-[var(--color-text-global)]">{children}</p>
    </div>
  );
}

type SplitWindowProperties = SplitPostOptions & {
  /** What was chosen on the row: its category starts the first line, its memo the window's. */
  draft: InboxDraft | undefined;
  bankAccountLabel: string;
  /** *+ Add new* in a line's *Category*, as the row's; none for a key that may not open accounts. */
  onAddCategory?: (name: string, choose: (fullName: string) => void) => void;
  /** The company's projects: each line can be given one (docs/parity/projects.md, part 4); null until they're in. */
  projects: readonly Project[] | null;
  /** *+ Add new* in a line's *Project*; none for a key that may not add projects. */
  onAddProject?: AddProject;
  onClose: () => void;
  onPosted: () => void;
};

/**
 * *Split transaction* (docs/parity/bank-transactions.md, *Split*): the old
 * app's window, one bank transaction divided over several categories, each
 * with its own description, amount and, once the company has projects,
 * project. It posts once the lines add up to the bank's amount; a refusal
 * shows beside the button, the lines kept.
 */
export function SplitWindow({ draft, bankAccountLabel, onAddCategory, projects, onAddProject, onClose, onPosted, ...posting }: SplitWindowProperties) {
  const { entry, categories, canOpenEarlier } = posting;
  // As the row had them when the window opened.
  const [startingAccount] = useState(draft?.account ?? "");
  const [startingProject] = useState(takesProject(draft?.account ?? "") ? (draft?.project ?? "") : "");
  const [lines, setLines] = useState<SplitLine[]>(() => startingSplitLines(startingAccount, startingProject));
  const [memo, setMemo] = useState(draft?.memo.trim() || entry.description || entry.payee || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const postSplit = useSplitPost(posting);

  const windowReference = useRef<HTMLDivElement>(null);
  useBodyScrollLock(true);
  useFocusTrap(windowReference, true);
  useEscape(true, () => void close());

  const { spent } = spentAndReceived(entry.amount);
  const totals = splitTotals(lines, entry.amount);
  const money = (number: string) => formatAmount({ number, currency: entry.amount.currency });
  const balanced = totals.difference === "0";
  const ready = splitReady(lines, entry.amount);
  const listed = rowCategories(categories, entry.date, canOpenEarlier);
  // The *Project* column, once the company has a project a line can be given.
  const projectOptions = projects === null ? [] : projectChoices(projects, lines.map((line) => line.project));

  async function close() {
    if (saving) return;
    const discard = !splitTyped(lines, startingAccount, startingProject) || (await requestConfirmation({ title: "Discard this split?", message: "The lines you typed won't be kept.", cancelLabel: "Keep editing", confirmLabel: "Discard" }));
    if (discard) onClose();
  }

  async function post() {
    setSaving(true);
    setError(null);
    const outcome = await postSplit(lines, memo);
    if (outcome.posted) {
      onPosted();
      return;
    }
    setError(outcome.error);
    setSaving(false);
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-stretch justify-center bg-black/40 p-4">
      <div
        ref={windowReference}
        role="dialog"
        aria-modal="true"
        aria-label="Split transaction"
        tabIndex={-1}
        className="flex w-full max-w-[1280px] flex-col overflow-hidden rounded-lg bg-[var(--color-container-background-primary)] shadow-2xl outline-none"
      >
        <header className="flex items-center justify-between bg-[var(--color-container-background-accent)] px-8 py-5">
          <h2 className="text-2xl text-[var(--color-text-global)]">Split transaction</h2>
          <button type="button" onClick={() => void close()} aria-label="Close" className="text-[var(--color-icon-secondary)] hover:text-[var(--color-text-global)]">
            <X className="h-6 w-6" aria-hidden="true" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-8 pb-6">
          <div className="flex flex-wrap items-end justify-between gap-6 border-b-2 border-[var(--color-divider-tertiary)] py-6">
            <Summary label="Bank account">{bankAccountLabel}</Summary>
            <Summary label="Date">{formatShortDate(entry.date)}</Summary>
            <Summary label="Full bank description">{entry.description ?? "—"}</Summary>
            <div className="text-right">
              <p className="text-xs font-medium uppercase text-[var(--color-text-primary)]">{spent ? "Spent" : "Received"}</p>
              <p className="mt-1 text-5xl tabular-nums text-[var(--color-text-global)]">{money(totals.original)}</p>
            </div>
          </div>

          <div className="mt-6">
            <SplitLinesTable lines={lines} onLines={setLines} total={entry.amount} options={listed} onAddAccount={onAddCategory} projectOptions={projectOptions.length > 0 ? projectOptions : null} onAddProject={onAddProject} />
          </div>

          <div className="mt-3 flex flex-wrap items-start justify-between gap-6">
            <div className="flex items-center gap-4">
              <Button variant="secondary" iconLeft={Plus} disabled={lines.length >= MOST_SPLIT_LINES} onClick={() => setLines((current) => withAddedLine(current, entry.amount))} className="!rounded-md">
                Add lines
              </Button>
              <button type="button" onClick={() => setLines(startingSplitLines(startingAccount, startingProject))} className="font-medium text-[var(--color-link-action)] hover:underline">
                Reset
              </button>
            </div>
            <dl className="grid min-w-[min(360px,100%)] grid-cols-[1fr_auto] gap-x-12 gap-y-1 text-base font-medium tabular-nums text-[var(--color-text-global)]">
              <dt>Split amount</dt>
              <dd className="text-right">{money(totals.split)}</dd>
              <dt>Original amount</dt>
              <dd className="text-right">{money(totals.original)}</dd>
              <dt>Difference</dt>
              <dd className={`text-right ${balanced ? "" : "text-[var(--color-negative)]"}`}>{money(totals.difference)}</dd>
            </dl>
          </div>

          <div className="mt-6 border-b-2 border-[var(--color-divider-tertiary)] pb-6">
            <InputField label="Memo" value={memo} onChange={(event) => setMemo(event.target.value)} className="!h-11 !text-base" />
          </div>
        </div>

        <footer className="flex items-center justify-between gap-4 border-t border-[var(--color-divider-tertiary)] px-8 py-4">
          <button type="button" onClick={() => void close()} className="px-3 text-base font-medium text-[var(--color-text-global)] hover:underline">
            Cancel
          </button>
          <div className="flex items-center gap-4">
            {error !== null ? (
              <p role="alert" className="text-sm text-[var(--color-negative)]">
                {error}
              </p>
            ) : null}
            <Button variant="primary" disabled={!ready || saving} onClick={() => void post()} className="!rounded-md">
              {saving ? "Posting..." : "Split and post"}
            </Button>
          </div>
        </footer>
      </div>
    </div>
  );
}
