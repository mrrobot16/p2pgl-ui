"use client";

import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { FilterSelect } from "@/components/ui/filter-select";
import { SidePanel } from "@/components/ui/side-panel";
import { SetFiscalYearStartDocument, type SetFiscalYearStartMutation } from "@/graphql/generated/ledger/company-label";
import { MONTH_NAMES, daysIn, fiscalYearStartValue, withMonth, type FiscalYearStart } from "@/lib/company/fiscal-year";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { GlNodeError } from "@/lib/gl-node/client";
import { sendLedgerRequests } from "@/lib/gl-node/use-ledger-query";

const FIRST_OF_JANUARY: FiscalYearStart = { month: 1, day: 1 };

/**
 * *Edit* on *Fiscal year starts* (docs/parity/reports.md, step 13): a month
 * and a day, sent as gl-node's `MM-DD`. Once set it can be changed but not
 * removed, which the hint says.
 */
export function FiscalYearPanel({ current, onClose, onSaved }: { current: FiscalYearStart | null; onClose: () => void; onSaved: (start: string) => void }) {
  const { active } = useCompanies();
  const [start, setStart] = useState<FiscalYearStart>(current ?? FIRST_OF_JANUARY);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save(event?: FormEvent) {
    event?.preventDefault();
    if (!active) return;
    setSaving(true);
    setError(null);
    try {
      const [answer] = await sendLedgerRequests(active, [{ operation: SetFiscalYearStartDocument.toString(), variables: { start: fiscalYearStartValue(start) } }], new AbortController().signal);
      onSaved((answer as SetFiscalYearStartMutation).setFiscalYearStart);
    } catch (refusal) {
      setError(refusal instanceof GlNodeError && refusal.code === "INVALID_INPUT" ? refusal.message : connectionErrorMessage(refusal, active.nodeUrl));
      setSaving(false);
    }
  }

  return (
    <SidePanel
      open
      onClose={onClose}
      title="Fiscal year"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void save()} disabled={saving}>
            {saving ? "Saving..." : "Save"}
          </Button>
        </>
      }
    >
      <form onSubmit={(event) => void save(event)}>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-xs text-[var(--color-text-primary)]">Fiscal year starts</legend>
          <div className="flex gap-3">
            <FilterSelect label="Month" value={String(start.month)} onChange={(value) => setStart((previous) => withMonth(previous, Number.parseInt(value, 10)))} className="w-48" disabled={saving}>
              {MONTH_NAMES.map((name, index) => (
                <option key={name} value={index + 1}>
                  {name}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect label="Day" value={String(start.day)} onChange={(value) => setStart((previous) => ({ ...previous, day: Number.parseInt(value, 10) }))} className="w-28" disabled={saving}>
              {Array.from({ length: daysIn(start.month) }, (unused, index) => (
                <option key={index + 1} value={index + 1}>
                  {index + 1}
                </option>
              ))}
            </FilterSelect>
          </div>
          <p className="text-xs text-[var(--color-icon-secondary)]">
            The Balance Sheet splits income into Retained Earnings and this year&apos;s Net Income from this day. Once set, it can be changed but not removed.
          </p>
          {error ? (
            <p role="alert" className="text-xs text-[var(--color-negative)]">
              {error}
            </p>
          ) : null}
        </fieldset>
      </form>
    </SidePanel>
  );
}
