"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { InputField } from "@/components/ui/input-field";
import { isCurrencyCode } from "@/lib/accounts/account-names";
import { BALANCE_SHEET_ROOTS } from "@/lib/accounts/account-type-keys";
import { formatShortDate, todayIsoDate } from "@/lib/reports/dates";
import { shownPath, type AccountNames } from "@/lib/accounts/account-display";

export type CurrencyPick = { currencies: string[]; any: boolean };

/**
 * *Currency*: the books' currencies, each a checkbox, *Another currency*
 * to add one, and *Any currency*, which clears the others (the
 * maintainer, 2026-11-30: one, several or any).
 */
export function CurrencyChoice({ known, pick, error, onChange }: { known: readonly string[]; pick: CurrencyPick; error?: string; onChange: (pick: CurrencyPick) => void }) {
  const [another, setAnother] = useState("");
  const [anotherError, setAnotherError] = useState<string | null>(null);
  const listed = [...new Set([...known, ...pick.currencies])];

  function add() {
    const code = another.trim().toUpperCase();
    if (!isCurrencyCode(code)) {
      setAnotherError("Use a currency code such as CAD.");
      return;
    }
    setAnotherError(null);
    setAnother("");
    if (!pick.currencies.includes(code)) onChange({ currencies: [...pick.currencies, code], any: false });
  }

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-xs text-[var(--color-text-primary)]">Currency</legend>
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        {listed.map((code) => (
          <Checkbox
            key={code}
            label={code}
            checked={!pick.any && pick.currencies.includes(code)}
            disabled={pick.any}
            onChange={(event) => onChange({ any: false, currencies: event.target.checked ? [...pick.currencies, code] : pick.currencies.filter((each) => each !== code) })}
          />
        ))}
        <Checkbox label="Any currency" checked={pick.any} onChange={(event) => onChange({ currencies: event.target.checked ? [] : pick.currencies, any: event.target.checked })} />
      </div>
      {pick.any ? null : (
        <div className="flex items-start gap-2">
          <InputField
            aria-label="Another currency"
            placeholder="Another currency"
            size="sm"
            className="w-44"
            value={another}
            error={anotherError ?? undefined}
            onChange={(event) => setAnother(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                add();
              }
            }}
          />
          <Button size="sm" variant="secondary" onClick={add} disabled={another.trim() === ""}>
            Add
          </Button>
        </div>
      )}
      {error ? (
        <p role="alert" className="text-xs text-[var(--color-negative)]">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

/**
 * QuickBooks' preview: the statement the account lands on, its root's
 * open accounts, and the new one in place, marked.
 */
export function AccountPreview({ root, openNames, newName, names }: { root: string; openNames: readonly string[]; newName: string; names: AccountNames }) {
  const listed = [...new Set([...openNames.filter((name) => name.startsWith(`${root}:`)), ...(newName ? [newName] : [])])].sort((first, second) => first.localeCompare(second));
  return (
    <section aria-label="New account preview" className="border-t border-[var(--color-divider-tertiary)] pt-5">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-[var(--color-text-global)]">{BALANCE_SHEET_ROOTS.includes(root) ? "Balance Sheet" : "Profit and Loss"}</h3>
        <span className="rounded bg-[var(--color-link-action)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">New account preview</span>
      </div>
      <p className="mt-0.5 text-xs text-[var(--color-icon-secondary)]">{`Active accounts as of ${formatShortDate(todayIsoDate())}`}</p>
      <ul className="mt-3 space-y-2 border-t border-[var(--color-divider-tertiary)] pt-3">
        {listed.length === 0 ? <li className="pl-4 text-sm text-[var(--color-icon-secondary)]">No accounts of this type yet.</li> : null}
        {listed.map((name) =>
          name === newName ? (
            <li key={name} className="rounded-md border border-[var(--color-link-action)] bg-[var(--color-action-passive-subtle-hover)] px-3 py-2 text-sm font-semibold text-[var(--color-link-action)]">
              {shownPath(names, name)}
            </li>
          ) : (
            <li key={name} className="pl-4 text-sm text-[var(--color-text-primary)]">
              {shownPath(names, name)}
            </li>
          )
        )}
      </ul>
    </section>
  );
}
