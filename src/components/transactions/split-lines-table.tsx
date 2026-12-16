"use client";

import { Trash2 } from "lucide-react";
import { useLayoutEffect, useRef } from "react";

import { InputField } from "@/components/ui/input-field";
import { Select, type SelectOption } from "@/components/ui/select";
import { optionsWithChosen, type RowCategory } from "@/lib/banking/row-categories";
import { FEWEST_SPLIT_LINES, lineWithAccount, splitAmount, withLastLineFilled, type SplitLine } from "@/lib/banking/split";
import type { Amount } from "@/lib/money/amounts";
import { PROJECT_HINT, takesProject } from "@/lib/projects/projects";
import { REFERENCE_MAXIMUM_LENGTH } from "@/lib/transactions/entry-metadata";

const HEADING = "px-3 py-3 text-left text-sm font-semibold uppercase text-[var(--color-text-global)]";
const NEXT_HEADING = `${HEADING} border-l border-[var(--color-divider-tertiary)]`;

/** An amount: selected when entered, so typing replaces it, and again when what's left fills it just after. */
export function AmountField({ value, label, disabled, onChange, onLeave }: { value: string; label: string; disabled?: boolean; onChange: (amount: string) => void; onLeave?: () => void }) {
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
      disabled={disabled}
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

type SplitLinesTableProperties = {
  lines: readonly SplitLine[];
  onLines: (change: (current: SplitLine[]) => SplitLine[]) => void;
  /** The amount the lines add up to, in its account's sign. */
  total: Amount;
  options: RowCategory[];
  /** *+ Add new* in a line's *Category*, with the name typed; none for a key that may not open accounts. */
  onAddAccount?: (name: string, choose: (fullName: string) => void) => void;
  /** The projects a line can be given (docs/parity/projects.md, part 4): the *Project* column shows with them; none without. */
  projectOptions?: readonly SelectOption[] | null;
  /** *+ Add new* in a line's *Project*; none for a key that may not add projects. */
  onAddProject?: (name: string, choose: (identifier: string) => void) => void;
};

/**
 * The lines of a split, for the bank's split window and the register's
 * entry row: a category, a description and an amount each, and a project
 * where the screen offers them (open on an income or expense category
 * only, as a journal entry's line).
 */
export function SplitLinesTable({ lines, onLines, total, options, onAddAccount, projectOptions = null, onAddProject }: SplitLinesTableProperties) {
  const update = (key: string, patch: Partial<SplitLine>) => onLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  const chooseAccount = (key: string, account: string) => onLines((current) => current.map((line) => (line.key === key ? lineWithAccount(line, account) : line)));
  const withProjects = projectOptions !== null;
  return (
    <table className="w-full min-w-[640px] table-fixed border-collapse text-sm">
      <colgroup>
        {/* With *Project*, Category and Amount give it some of their room. */}
        <col className={withProjects ? "w-[32%]" : "w-[40%]"} />
        <col />
        {withProjects ? <col className="w-[20%]" /> : null}
        <col className={withProjects ? "w-[16%]" : "w-[18%]"} />
        <col className="w-12" />
      </colgroup>
      <thead>
        <tr className="border-b border-[var(--color-divider-tertiary)]">
          <th className={HEADING}>Category</th>
          <th className={NEXT_HEADING}>Description</th>
          {withProjects ? <th className={NEXT_HEADING}>Project</th> : null}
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
                onChange={(account) => chooseAccount(line.key, account)}
                options={optionsWithChosen(options, line.account)}
                placeholder="Select category"
                allowCustomValue={false}
                clearable
                onAddNew={onAddAccount ? (name) => onAddAccount(name, (account) => chooseAccount(line.key, account)) : undefined}
                inputAttributes={{ "aria-label": `Category, line ${index + 1}` }}
              />
            </td>
            <td className="px-2 py-2">
              <InputField value={line.description} maxLength={REFERENCE_MAXIMUM_LENGTH} onChange={(event) => update(line.key, { description: event.target.value })} aria-label={`Description, line ${index + 1}`} />
            </td>
            {withProjects ? (
              <td className="px-2 py-2" title={takesProject(line.account) ? undefined : PROJECT_HINT}>
                <Select
                  value={line.project}
                  onChange={(project) => update(line.key, { project })}
                  options={[...projectOptions]}
                  placeholder=""
                  allowCustomValue={false}
                  clearable
                  disabled={!takesProject(line.account)}
                  onAddNew={onAddProject && takesProject(line.account) ? (name) => onAddProject(name, (project) => update(line.key, { project })) : undefined}
                  inputAttributes={{ "aria-label": `Project, line ${index + 1}` }}
                />
              </td>
            ) : null}
            <td className="px-2 py-2">
              <AmountField
                value={line.amount}
                label={`Amount, line ${index + 1}`}
                onChange={(amount) => update(line.key, { amount })}
                onLeave={() => onLines((current) => withLastLineFilled(current, line.key, total))}
              />
            </td>
            <td className="px-1 text-center">
              <button
                type="button"
                aria-label={`Remove line ${index + 1}`}
                disabled={lines.length <= FEWEST_SPLIT_LINES}
                onClick={() => onLines((current) => current.filter((each) => each.key !== line.key))}
                className="align-middle text-[var(--color-text-global)] hover:text-[var(--color-negative)] disabled:cursor-not-allowed disabled:opacity-30"
              >
                <Trash2 className="h-5 w-5" aria-hidden="true" />
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
