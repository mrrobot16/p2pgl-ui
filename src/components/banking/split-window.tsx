"use client";

import { Plus, Trash2, X } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { useSplitPost, type SplitPostOptions } from "@/components/banking/use-split-post";
import { Button } from "@/components/ui/button";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { InputField } from "@/components/ui/input-field";
import { Select } from "@/components/ui/select";
import { useBodyScrollLock } from "@/hooks/use-body-scroll-lock";
import { useEscape } from "@/hooks/use-escape";
import { useFocusTrap } from "@/hooks/use-focus-trap";
import { spentAndReceived, type InboxDraft } from "@/lib/banking/inbox";
import { optionsWithChosen, rowCategories } from "@/lib/banking/row-categories";
import { FEWEST_SPLIT_LINES, MOST_SPLIT_LINES, splitAmount, splitReady, splitTotals, splitTyped, startingSplitLines, withAddedLine, withLastLineFilled, type SplitLine } from "@/lib/banking/split";
import { formatAmount } from "@/lib/money/format-amount";
import { formatShortDate } from "@/lib/reports/dates";
import { REFERENCE_MAXIMUM_LENGTH } from "@/lib/transactions/entry-metadata";

const HEADING = "px-3 py-3 text-left text-sm font-semibold uppercase text-[var(--color-text-global)]";
const NEXT_HEADING = `${HEADING} border-l border-[var(--color-divider-tertiary)]`;

function Summary({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium uppercase text-[var(--color-text-primary)]">{label}</p>
      <p className="mt-1 break-words text-2xl text-[var(--color-text-global)]">{children}</p>
    </div>
  );
}

/** A line's *Amount*: selected when entered, so typing replaces it, and again when what's left fills it just after. */
function AmountField({ value, label, onChange, onLeave }: { value: string; label: string; onChange: (amount: string) => void; onLeave: () => void }) {
  // Set when focus selected the amount, so the click that focused the field doesn't undo it on mouse up.
  const selectedOnFocus = useRef(false);
  const inputReference = useRef<HTMLInputElement>(null);
  const typed = useRef(value);
  useLayoutEffect(() => {
    if (value !== typed.current && document.activeElement === inputReference.current) inputReference.current?.select();
    typed.current = value;
  }, [value]);
  return (
    <InputField
      ref={inputReference}
      value={value}
      aria-label={label}
      aria-invalid={value.trim() !== "" && splitAmount(value) === null ? true : undefined}
      onChange={(event) => {
        typed.current = event.target.value;
        onChange(event.target.value);
      }}
      onFocus={(event) => {
        event.target.select();
        selectedOnFocus.current = true;
      }}
      onMouseUp={(event) => {
        if (selectedOnFocus.current) event.preventDefault();
        selectedOnFocus.current = false;
      }}
      onBlur={onLeave}
      className="text-right tabular-nums aria-[invalid=true]:border-[var(--color-negative)]"
    />
  );
}

type SplitWindowProperties = SplitPostOptions & {
  /** What was chosen on the row: its category starts the first line, its memo the window's. */
  draft: InboxDraft | undefined;
  bankAccountLabel: string;
  /** *+ Add new* in a line's *Category*, as the row's; none for a key that may not open accounts. */
  onAddCategory?: (name: string, choose: (fullName: string) => void) => void;
  onClose: () => void;
  onPosted: () => void;
};

/**
 * *Split transaction* (docs/parity/bank-transactions.md, *Split*): the old
 * app's window, one bank transaction divided over several categories, each
 * with its own description and amount. It posts once the lines add up to
 * the bank's amount; a refusal shows beside the button, the lines kept.
 */
export function SplitWindow({ draft, bankAccountLabel, onAddCategory, onClose, onPosted, ...posting }: SplitWindowProperties) {
  const { entry, categories, canOpenEarlier } = posting;
  // As the row had them when the window opened.
  const [startingAccount] = useState(draft?.account ?? "");
  const [lines, setLines] = useState<SplitLine[]>(() => startingSplitLines(startingAccount));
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

  const update = (key: string, patch: Partial<SplitLine>) => setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));

  async function close() {
    if (saving) return;
    const discard = !splitTyped(lines, startingAccount) || (await requestConfirmation({ title: "Discard this split?", message: "The lines you typed won't be kept.", cancelLabel: "Keep editing", confirmLabel: "Discard" }));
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

          <table className="mt-6 w-full min-w-[640px] table-fixed border-collapse text-sm">
            <colgroup>
              <col className="w-[40%]" />
              <col />
              <col className="w-[18%]" />
              <col className="w-12" />
            </colgroup>
            <thead>
              <tr className="border-b border-[var(--color-divider-tertiary)]">
                <th className={HEADING}>Category</th>
                <th className={NEXT_HEADING}>Description</th>
                <th className={`${NEXT_HEADING} !text-right`}>Amount</th>
                <th aria-label="Remove line" />
              </tr>
            </thead>
            <tbody>
              {lines.map((line, index) => (
                <tr key={line.key} className="border-b border-[var(--color-divider-tertiary)] align-middle">
                  <td className="px-2 py-2">
                    <Select
                      value={line.account}
                      onChange={(account) => update(line.key, { account })}
                      options={optionsWithChosen(listed, line.account)}
                      placeholder="Select category"
                      allowCustomValue={false}
                      clearable
                      onAddNew={onAddCategory ? (name) => onAddCategory(name, (account) => update(line.key, { account })) : undefined}
                      inputAttributes={{ "aria-label": `Category, line ${index + 1}` }}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <InputField value={line.description} maxLength={REFERENCE_MAXIMUM_LENGTH} onChange={(event) => update(line.key, { description: event.target.value })} aria-label={`Description, line ${index + 1}`} />
                  </td>
                  <td className="px-2 py-2">
                    <AmountField
                      value={line.amount}
                      label={`Amount, line ${index + 1}`}
                      onChange={(amount) => update(line.key, { amount })}
                      onLeave={() => setLines((current) => withLastLineFilled(current, line.key, entry.amount))}
                    />
                  </td>
                  <td className="px-1 text-center">
                    <button
                      type="button"
                      aria-label={`Remove line ${index + 1}`}
                      disabled={lines.length <= FEWEST_SPLIT_LINES}
                      onClick={() => setLines((current) => current.filter((each) => each.key !== line.key))}
                      className="align-middle text-[var(--color-text-global)] hover:text-[var(--color-negative)] disabled:cursor-not-allowed disabled:opacity-30"
                    >
                      <Trash2 className="h-5 w-5" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-3 flex flex-wrap items-start justify-between gap-6">
            <div className="flex items-center gap-4">
              <Button variant="secondary" iconLeft={Plus} disabled={lines.length >= MOST_SPLIT_LINES} onClick={() => setLines((current) => withAddedLine(current, entry.amount))} className="!rounded-md">
                Add lines
              </Button>
              <button type="button" onClick={() => setLines(startingSplitLines(startingAccount))} className="font-medium text-[var(--color-link-action)] hover:underline">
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
