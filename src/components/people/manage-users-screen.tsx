"use client";

import { ChevronDown, Search } from "lucide-react";
import { useState } from "react";

import { KeyPanel, PersonPanel, type PanelChange, type PanelMode } from "@/components/people/person-panel";
import { Button } from "@/components/ui/button";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { DropdownMenu, type DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { COLUMN_LINES, useColumnResize } from "@/components/ui/column-resize";
import { useToast } from "@/components/ui/toast/toast-context";
import { RetryButton } from "@/components/ui/retry-button";
import { AccessListDocument, GrantPersonAccessDocument, RenamePersonDocument, RevokePersonAccessDocument, type GrantPersonAccessMutation, type GrantPersonAccessMutationVariables } from "@/graphql/generated/ledger/people";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { forgetCompany, rememberCompany, rememberKeyHolder, useCompanies } from "@/lib/companies/use-companies";
import { useAllows } from "@/lib/companies/use-key-holder";
import { GlNodeError } from "@/lib/gl-node/client";
import { sendLedgerRequests, useLedgerQuery } from "@/lib/gl-node/use-ledger-query";
import { roleLabel, shownPeople, statusText, type Person } from "@/lib/people/people";
import { formatShortDate } from "@/lib/reports/dates";

/** What a key that isn't an admin's is told (the maintainer, 2026-11-29). */
const NEEDS_ADMIN = "Managing users needs an admin key.";

const HEADER_CELL = "relative h-12 overflow-hidden text-ellipsis whitespace-nowrap px-4 text-left text-sm font-semibold text-[var(--color-text-global)]";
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
  const allows = useAllows();
  const ownUserId = active?.keyHolder?.userId ?? null;
  const isOwn = (person: Pick<Person, "userId">) => ownUserId !== null && person.userId === ownUserId;
  const { toast } = useToast();
  const answer = useLedgerQuery(AccessListDocument, {});
  const [search, setSearch] = useState("");
  const [panel, setPanel] = useState<PanelMode | null>(null);
  // Each heading's right edge resizes its column; Name takes what's left.
  const columns = useColumnResize("users", 5, 0);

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
      // Your own new key replaces the one this browser keeps (the old one stops working).
      const own = variables.userId !== undefined && variables.userId !== null && isOwn({ userId: variables.userId });
      if (own && active) rememberCompany({ ...active, apiKey: grantAccess.key });
      setPanel({ kind: "key", name: grantAccess.name, key: grantAccess.key, added: !variables.userId, own });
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
    const own = isOwn(person);
    const confirmed = await requestConfirmation(
      own
        ? {
            title: "Remove your own access?",
            message: "Your key stops working on every server of this company, and this browser forgets the company.",
            confirmLabel: "Remove my access"
          }
        : {
            title: `Remove ${person.name}'s access?`,
            message: "Their key stops working on every server of this company. If it's your own key, you lose access too.",
            confirmLabel: "Remove access"
          }
    );
    if (!confirmed) return;
    try {
      await ask(RevokePersonAccessDocument.toString(), { userId: person.userId });
      if (own && active) {
        // The key is gone: forget the company here and open the next one, or sign-in.
        forgetCompany(active.identifier);
        window.location.assign("/app");
        return;
      }
      toast({ variant: "success", title: `${person.name}'s access removed` });
      answer.retry();
    } catch (error) {
      toast({ variant: "error", title: messageFor(error) });
    }
  }

  const people = answer.data ? shownPeople(answer.data.accessList, search) : [];

  /** A row's *Edit* ▾: only what `me` says the key may change here (docs/parity/me.md). */
  function editItems(person: Person): DropdownMenuItem[] {
    const items: Array<DropdownMenuItem | false> = [
      allows("renameUser") && { label: "Rename", onSelect: () => setPanel({ kind: "rename", person }) },
      allows("grantAccess") && { label: "Change role or expiry", onSelect: () => setPanel({ kind: "role", person }) },
      allows("grantAccess") && { label: "New key", onSelect: () => void newKey(person) },
      allows("revokeAccess") && { label: "Remove access", onSelect: () => void remove(person) }
    ];
    return items.filter((item): item is DropdownMenuItem => item !== false);
  }

  let body;
  if (answer.error !== null) {
    body = isForbidden(answer.error) ? (
      <p role="alert" className="py-6 text-sm text-[var(--color-text-primary)]">
        {NEEDS_ADMIN}
      </p>
    ) : (
      <div role="alert" className="flex flex-col items-start gap-3 py-6 text-sm text-[var(--color-negative)]">
        {connectionErrorMessage(answer.error, active?.nodeUrl ?? "")}
        <RetryButton error={answer.error} onRetry={answer.retry} />
      </div>
    );
  } else {
    body = (
      <table style={columns.tableStyle} className={`${COLUMN_LINES} w-full min-w-[760px] table-fixed border-collapse`}>
        <colgroup>
          <col  style={columns.columnStyle(0)} />
          <col className="w-40" style={columns.columnStyle(1)} />
          <col className="w-40" style={columns.columnStyle(2)} />
          <col className="w-32" style={columns.columnStyle(3)} />
          <col className="w-32" style={columns.columnStyle(4)} />
        </colgroup>
        <thead className="border-b border-[var(--color-table-divider-strong)]">
          <tr>
            <th className={HEADER_CELL}>
              Name
              {columns.handle(0, "Name")}
            </th>
            <th className={HEADER_CELL}>
              Role
              {columns.handle(1, "Role")}
            </th>
            <th className={HEADER_CELL}>
              Key expires
              {columns.handle(2, "Key expires")}
            </th>
            <th className={HEADER_CELL}>
              Status
              {columns.handle(3, "Status")}
            </th>
            <th className={`${HEADER_CELL} text-right`}>
              Action
              {columns.handle(4, "Action")}
            </th>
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
                  <td className={`${CELL} truncate text-[var(--color-text-global)]`}>{isOwn(person) ? `${person.name} (you)` : person.name}</td>
                  <td className={CELL}>{roleLabel(person.role)}</td>
                  <td className={CELL}>{person.expires ? formatShortDate(person.expires) : "—"}</td>
                  <td className={`${CELL} ${person.expired ? "text-[var(--color-negative)]" : ""}`}>{statusText(person)}</td>
                  <td className={`${CELL} text-right`}>
                    {editItems(person).length > 0 ? (
                      <DropdownMenu
                        align="right"
                        items={editItems(person)}
                        trigger={(attributes) => (
                          <Button {...attributes} variant="secondary" size="sm" aria-label={`Edit ${person.name}`}>
                            Edit
                            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        )}
                      />
                    ) : null}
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
        {allows("grantAccess") ? (
          <Button variant="primary" onClick={() => setPanel({ kind: "add" })}>
            Add user
          </Button>
        ) : null}
      </div>
      <div className="overflow-x-auto">{body}</div>

      {panel?.kind === "key" ? (
        <KeyPanel
          name={panel.name}
          personKey={panel.key}
          onClose={() => {
            if (panel.added) toast({ variant: "success", title: `${panel.name} added` });
            // Your own role may have changed with your new key: `me` is asked again.
            if (panel.own && active) rememberKeyHolder(active.identifier, null);
            setPanel(null);
          }}
        />
      ) : panel ? (
        <PersonPanel key={JSON.stringify(panel)} mode={panel} onClose={() => setPanel(null)} onSave={(change) => saveFromPanel(panel, change)} />
      ) : null}
    </>
  );
}
