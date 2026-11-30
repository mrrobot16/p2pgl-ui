"use client";

import { ChevronDown, Search } from "lucide-react";
import { useState } from "react";

import { KeyPanel, PersonPanel, type PanelChange, type PanelMode } from "@/components/people/person-panel";
import { Button } from "@/components/ui/button";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast/toast-context";
import {
  AccessListDocument,
  GrantPersonAccessDocument,
  RenamePersonDocument,
  RevokePersonAccessDocument,
  type GrantPersonAccessMutation,
  type GrantPersonAccessMutationVariables
} from "@/graphql/generated/ledger";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { GlNodeError } from "@/lib/gl-node/client";
import { sendLedgerRequests, useLedgerQuery } from "@/lib/gl-node/use-ledger-query";
import { roleLabel, shownPeople, statusText, type Person } from "@/lib/people/people";
import { formatShortDate } from "@/lib/reports/dates";

/** What a key that isn't an admin's is told (the maintainer, 2026-11-29). */
const NEEDS_ADMIN = "Managing users needs an admin key.";

const HEADER_CELL = "h-12 px-4 text-left text-sm font-semibold text-[var(--color-text-global)]";
const CELL = "px-4 py-3 text-sm text-[var(--color-text-primary)]";

function isForbidden(error: unknown): boolean {
  return error instanceof GlNodeError && error.kind === "forbidden";
}

/**
 * Settings › Manage users (docs/parity/people.md): everyone with access to
 * the company, their role and key's expiry, and an admin's changes:
 * adding someone (their key shown once), renaming, a new role or key, and
 * removing access.
 */
export function ManageUsersScreen() {
  const { active } = useCompanies();
  const { toast } = useToast();
  const answer = useLedgerQuery(AccessListDocument, {});
  const [search, setSearch] = useState("");
  const [panel, setPanel] = useState<PanelMode | null>(null);

  async function ask<Result>(operation: string, variables: Record<string, unknown>): Promise<Result> {
    if (!active) throw new Error("No company is open.");
    const [result] = await sendLedgerRequests(active, [{ operation, variables }], new AbortController().signal);
    return result as Result;
  }

  function messageFor(error: unknown): string {
    return isForbidden(error) ? NEEDS_ADMIN : connectionErrorMessage(error, active?.nodeUrl ?? "");
  }

  /** A grant: a new person, or a new role, expiry and key for one listed. Shows the key after. */
  async function grant(variables: GrantPersonAccessMutationVariables): Promise<string | null> {
    try {
      const { grantAccess } = await ask<GrantPersonAccessMutation>(GrantPersonAccessDocument.toString(), variables);
      setPanel({ kind: "key", name: grantAccess.name, key: grantAccess.key, added: !variables.userId });
      answer.retry();
      return null;
    } catch (error) {
      return messageFor(error);
    }
  }

  async function newKeyConfirmed(person: Person): Promise<boolean> {
    return requestConfirmation({ title: `Give ${person.name} a new key?`, message: "Their current key stops working.", confirmLabel: "Give a new key" });
  }

  async function saveFromPanel(mode: Exclude<PanelMode, { kind: "key" }>, change: PanelChange): Promise<string | null> {
    if (mode.kind === "add") return grant({ name: change.name, role: change.role, expires: change.expires });
    if (mode.kind === "role") {
      if (!(await newKeyConfirmed(mode.person))) return null;
      return grant({ userId: mode.person.userId, role: change.role, expires: change.expires });
    }
    try {
      await ask(RenamePersonDocument.toString(), { userId: mode.person.userId, name: change.name });
      toast({ variant: "success", title: `${change.name} renamed` });
      setPanel(null);
      answer.retry();
      return null;
    } catch (error) {
      return messageFor(error);
    }
  }

  async function newKey(person: Person) {
    if (!(await newKeyConfirmed(person))) return;
    const refused = await grant({ userId: person.userId, role: person.role, expires: person.expires });
    if (refused) toast({ variant: "error", title: refused });
  }

  async function remove(person: Person) {
    const confirmed = await requestConfirmation({
      title: `Remove ${person.name}'s access?`,
      message: "Their key stops working on every server of this company. If it's your own key, you lose access too.",
      confirmLabel: "Remove access"
    });
    if (!confirmed) return;
    try {
      await ask(RevokePersonAccessDocument.toString(), { userId: person.userId });
      toast({ variant: "success", title: `${person.name}'s access removed` });
      answer.retry();
    } catch (error) {
      toast({ variant: "error", title: messageFor(error) });
    }
  }

  const people = answer.data ? shownPeople(answer.data.accessList, search) : [];

  let body;
  if (answer.error !== null) {
    body = isForbidden(answer.error) ? (
      <p role="alert" className="py-6 text-sm text-[var(--color-text-primary)]">
        {NEEDS_ADMIN}
      </p>
    ) : (
      <div role="alert" className="flex flex-col items-start gap-3 py-6 text-sm text-[var(--color-negative)]">
        {connectionErrorMessage(answer.error, active?.nodeUrl ?? "")}
        <Button size="sm" onClick={answer.retry}>
          Try again
        </Button>
      </div>
    );
  } else {
    body = (
      <table className="w-full min-w-[760px] table-fixed border-collapse">
        <colgroup>
          <col />
          <col className="w-40" />
          <col className="w-40" />
          <col className="w-32" />
          <col className="w-32" />
        </colgroup>
        <thead className="border-b border-[var(--color-table-divider-strong)]">
          <tr>
            <th className={HEADER_CELL}>Name</th>
            <th className={HEADER_CELL}>Role</th>
            <th className={HEADER_CELL}>Key expires</th>
            <th className={HEADER_CELL}>Status</th>
            <th className={`${HEADER_CELL} text-right`}>Action</th>
          </tr>
        </thead>
        <tbody>
          {answer.data === null
            ? Array.from({ length: 4 }, (unused, index) => (
                <tr key={index} className="border-t border-[var(--color-table-divider)]">
                  {Array.from({ length: 5 }, (unusedCell, cell) => (
                    <td key={cell} className={CELL}>
                      <Skeleton className="h-3.5 w-3/4 rounded" />
                    </td>
                  ))}
                </tr>
              ))
            : people.map((person) => (
                <tr key={person.userId} className="border-t border-[var(--color-table-divider)] hover:bg-[var(--color-table-row-hover)]">
                  <td className={`${CELL} truncate text-[var(--color-text-global)]`}>{person.name}</td>
                  <td className={CELL}>{roleLabel(person.role)}</td>
                  <td className={CELL}>{person.expires ? formatShortDate(person.expires) : "—"}</td>
                  <td className={`${CELL} ${person.expired ? "text-[var(--color-negative)]" : ""}`}>{statusText(person)}</td>
                  <td className={`${CELL} text-right`}>
                    <DropdownMenu
                      align="right"
                      items={[
                        { label: "Rename", onSelect: () => setPanel({ kind: "rename", person }) },
                        { label: "Change role or expiry", onSelect: () => setPanel({ kind: "role", person }) },
                        { label: "New key", onSelect: () => void newKey(person) },
                        { label: "Remove access", onSelect: () => void remove(person) }
                      ]}
                      trigger={(attributes) => (
                        <Button {...attributes} variant="secondary" size="sm" aria-label={`Edit ${person.name}`}>
                          Edit
                          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      )}
                    />
                  </td>
                </tr>
              ))}
        </tbody>
      </table>
    );
  }

  return (
    <>
      <h1 className="mb-6 text-[32px] font-normal leading-10 text-[var(--color-text-global)]">Manage users</h1>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-[266px] max-w-full">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-icon-secondary)]" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search..."
            aria-label="Search by name"
            className="h-9 w-full rounded border border-[var(--color-field-border)] bg-[var(--color-input-background)] pl-9 pr-3 text-sm text-[var(--color-input-text)] placeholder:text-[var(--color-text-disabled)]"
          />
        </div>
        <Button variant="primary" onClick={() => setPanel({ kind: "add" })}>
          Add user
        </Button>
      </div>
      <div className="overflow-x-auto">{body}</div>

      {panel?.kind === "key" ? (
        <KeyPanel
          name={panel.name}
          personKey={panel.key}
          onClose={() => {
            if (panel.added) toast({ variant: "success", title: `${panel.name} added` });
            setPanel(null);
          }}
        />
      ) : panel ? (
        <PersonPanel key={JSON.stringify(panel)} mode={panel} onClose={() => setPanel(null)} onSave={(change) => saveFromPanel(panel, change)} />
      ) : null}
    </>
  );
}
