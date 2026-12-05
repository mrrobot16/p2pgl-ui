"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";

import { FiscalYearPanel } from "@/components/company/fiscal-year-panel";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/input-field";
import { SidePanel } from "@/components/ui/side-panel";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast/toast-context";
import { RetryButton } from "@/components/ui/retry-button";
import { SetCompanyLabelDocument, type SetCompanyLabelMutation } from "@/graphql/generated/ledger/company-label";
import { MeDocument } from "@/graphql/generated/ledger/me";
import { fiscalYearStartText, readFiscalYearStart } from "@/lib/company/fiscal-year";
import { labelProblem } from "@/lib/companies/company";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { rememberKeyHolder, useCompanies } from "@/lib/companies/use-companies";
import { useAllows } from "@/lib/companies/use-key-holder";
import { GlNodeError } from "@/lib/gl-node/client";
import { sendLedgerRequests, useLedgerQuery } from "@/lib/gl-node/use-ledger-query";

const ROW = "grid grid-cols-[minmax(0,12rem)_minmax(0,1fr)_auto] items-center gap-4 border-t border-[var(--color-divider-tertiary)] px-6 py-5";

function InfoRow({ label, children, action }: { label: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className={ROW}>
      <dt className="text-sm font-semibold text-[var(--color-text-global)]">{label}</dt>
      <dd className="min-w-0 break-words text-sm text-[var(--color-text-primary)]">{children}</dd>
      <div className="justify-self-end">{action}</div>
    </div>
  );
}

/** *Edit*: the side panel that sets the Company name (`setLabel`). */
function NamePanel({ current, onClose, onSaved }: { current: string; onClose: () => void; onSaved: (label: string) => void }) {
  const { active } = useCompanies();
  const [label, setLabel] = useState(current);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save(event?: FormEvent) {
    event?.preventDefault();
    const problem = labelProblem(label);
    if (problem || !active) {
      setError(problem);
      return;
    }
    setSaving(true);
    try {
      const [answer] = await sendLedgerRequests(active, [{ operation: SetCompanyLabelDocument.toString(), variables: { label } }], new AbortController().signal);
      onSaved((answer as SetCompanyLabelMutation).setLabel);
    } catch (refusal) {
      setError(refusal instanceof GlNodeError && refusal.code === "INVALID_INPUT" ? refusal.message : connectionErrorMessage(refusal, active.nodeUrl));
      setSaving(false);
    }
  }

  return (
    <SidePanel
      open
      onClose={onClose}
      title="Company name"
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
        <InputField
          label="Company name"
          autoFocus
          autoComplete="organization"
          hint="Shown wherever this company is named, on every server of it."
          value={label}
          error={error ?? undefined}
          onChange={(event) => setLabel(event.target.value)}
        />
      </form>
    </SidePanel>
  );
}

/**
 * Settings › Company (docs/parity/company-label.md), as QuickBooks'
 * Settings › Company: a *Company info* card with the Company name, which
 * an admin edits, and the Company ID. One request: `me`, so a name set on
 * another browser or server shows, and is kept here too.
 */
export function CompanyScreen() {
  const { active } = useCompanies();
  const allows = useAllows();
  const { toast } = useToast();
  const answer = useLedgerQuery(MeDocument, {});
  const [editing, setEditing] = useState<"name" | "fiscal-year" | null>(null);
  const label = answer.data?.me.label ?? null;
  const fiscalYearStart = readFiscalYearStart(answer.data?.me.fiscalYearStart);

  // The name as the node has it now becomes the one this tab shows.
  useEffect(() => {
    const keyHolder = active?.keyHolder;
    if (!active || !keyHolder || !answer.data) return;
    const nodeLabel = answer.data.me.label ?? null;
    if (keyHolder.label === nodeLabel && active.label === (nodeLabel ?? active.ledgerName)) return;
    rememberKeyHolder(active.identifier, { ...keyHolder, label: nodeLabel });
  }, [active, answer.data]);

  function saved(newLabel: string) {
    const keyHolder = active?.keyHolder;
    if (active && keyHolder) rememberKeyHolder(active.identifier, { ...keyHolder, label: newLabel });
    setEditing(null);
    toast({ variant: "success", title: "Company name saved" });
    answer.retry();
  }

  return (
    <>
      <h1 className="mb-6 text-[32px] font-normal leading-10 text-[var(--color-text-global)]">Company</h1>
      <section aria-labelledby="company-info" className="max-w-3xl rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)]">
        <h2 id="company-info" className="px-6 pb-5 pt-6 text-lg font-semibold text-[var(--color-text-global)]">
          Company info
        </h2>
        <dl>
          <InfoRow
            label="Company name"
            action={
              allows("setLabel") && answer.data ? (
                <button type="button" onClick={() => setEditing("name")} aria-label="Edit company name" className="text-sm font-semibold text-[var(--color-link-text)] hover:underline">
                  Edit
                </button>
              ) : null
            }
          >
            {answer.error !== null ? (
              <span role="alert" className="flex flex-wrap items-center gap-3 text-[var(--color-negative)]">
                {connectionErrorMessage(answer.error, active?.nodeUrl ?? "")}
                <RetryButton error={answer.error} onRetry={answer.retry} />
              </span>
            ) : answer.data === null ? (
              <Skeleton className="h-4 w-48 rounded" />
            ) : label ? (
              label
            ) : (
              <span className="text-[var(--color-text-disabled)]">None set</span>
            )}
          </InfoRow>
          <InfoRow label="Company ID">
            <span className="font-mono text-[13px]">{active?.ledgerName}</span>
          </InfoRow>
          <InfoRow
            label="Fiscal year starts"
            action={
              allows("setFiscalYearStart") && answer.data ? (
                <button type="button" onClick={() => setEditing("fiscal-year")} aria-label="Edit fiscal year" className="text-sm font-semibold text-[var(--color-link-text)] hover:underline">
                  Edit
                </button>
              ) : null
            }
          >
            {answer.data === null ? (
              answer.error === null ? <Skeleton className="h-4 w-32 rounded" /> : null
            ) : fiscalYearStart ? (
              fiscalYearStartText(fiscalYearStart)
            ) : (
              <span className="text-[var(--color-text-disabled)]">None set</span>
            )}
          </InfoRow>
        </dl>
      </section>
      {editing === "name" ? <NamePanel current={label ?? ""} onClose={() => setEditing(null)} onSaved={saved} /> : null}
      {editing === "fiscal-year" ? (
        <FiscalYearPanel
          current={fiscalYearStart}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            toast({ variant: "success", title: "Fiscal year saved" });
            answer.retry();
          }}
        />
      ) : null}
    </>
  );
}
