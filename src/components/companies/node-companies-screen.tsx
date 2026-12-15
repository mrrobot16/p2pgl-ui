"use client";

import { MoreHorizontal } from "lucide-react";
import { useEffect, useEffectEvent, useState, type FormEvent } from "react";

import { NameServersPanel } from "@/components/companies/name-servers-panel";
import { AcceptPanel, AddCompanyPanel, InvitePanel, JoinPanel } from "@/components/companies/node-company-panels";
import { ServerSideCreationHint } from "@/components/companies/server-side-creation-hint";
import { Button } from "@/components/ui/button";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { InputField } from "@/components/ui/input-field";
import { Skeleton } from "@/components/ui/skeleton";
import { COLUMN_LINES, useColumnResize } from "@/components/ui/column-resize";
import { useToast } from "@/components/ui/toast/toast-context";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { nodeHost, nodeLedgers, removeLedger, restartLedger, type NodeLedger, type OperatorSession } from "@/lib/companies/node-companies";
import { keepCompany, useCompanies } from "@/lib/companies/use-companies";
import { useNodeEndpoint } from "@/lib/companies/use-node-endpoint";
import { subscribeToRereads } from "@/lib/gl-node/rereads";

const HEADER_CELL = "relative h-12 overflow-hidden text-ellipsis whitespace-nowrap px-4 text-left text-sm font-semibold text-[var(--color-text-global)]";
const CELL = "px-4 py-3 text-sm text-[var(--color-text-primary)]";

type Panel = { kind: "add" } | { kind: "invite" | "name-servers"; company: string; shown: string } | { kind: "join" } | { kind: "accept" };

/** A company as people know it: its name, or its ID until one is set. */
function shownName(ledger: NodeLedger): string {
  return ledger.label ?? ledger.name;
}

/** The operator key, asked when the screen opens (the maintainer, 2026-11-29): held in this page's memory only. */
function KeyPrompt({ nodeUrl, onOpened }: { nodeUrl: string; onOpened: (session: OperatorSession, ledgers: NodeLedger[]) => void }) {
  const [operatorKey, setOperatorKey] = useState("");
  const [refusal, setRefusal] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  async function open(event: FormEvent) {
    event.preventDefault();
    setChecking(true);
    setRefusal(null);
    const session = { nodeUrl, operatorKey: operatorKey.trim() };
    try {
      onOpened(session, await nodeLedgers(session));
    } catch (error) {
      setRefusal(connectionErrorMessage(error, nodeUrl, "operator"));
      setChecking(false);
    }
  }

  return (
    <form onSubmit={(event) => void open(event)} className="flex max-w-lg flex-col gap-4">
      <h2 className="text-lg font-semibold text-[var(--color-text-global)]">{`Companies on ${nodeHost(nodeUrl)}`}</h2>
      <p className="text-sm text-[var(--color-text-primary)]">Enter this node&apos;s operator key to see and manage its companies. It isn&apos;t kept: leaving this page forgets it.</p>
      <InputField label="Operator key" type="password" autoComplete="off" value={operatorKey} onChange={(event) => setOperatorKey(event.target.value)} error={refusal ?? undefined} />
      <div>
        <Button type="submit" variant="primary" disabled={checking || operatorKey.trim() === ""}>
          Continue
        </Button>
      </div>
    </form>
  );
}

/**
 * Settings › Node › Companies (docs/parity/companies-screen.md): the
 * companies on the node the open company is on, through its node endpoint
 * with the operator key, which the page holds only while it's open. A node
 * that keeps the endpoint closed (an installer's server) says companies are
 * managed on the server.
 */
export function NodeCompaniesScreen() {
  const { active } = useCompanies();
  const nodeUrl = active?.nodeUrl ?? "";
  const availability = useNodeEndpoint(nodeUrl);
  const { toast } = useToast();
  const [session, setSession] = useState<OperatorSession | null>(null);
  const [ledgers, setLedgers] = useState<NodeLedger[]>([]);
  const [panel, setPanel] = useState<Panel | null>(null);
  // Each heading's right edge resizes its column; Status takes what's left.
  const columns = useColumnResize("node-companies", 5, 1);

  async function reload(current: OperatorSession) {
    try {
      setLedgers(await nodeLedgers(current));
    } catch (error) {
      toast({ variant: "error", title: connectionErrorMessage(error, nodeUrl, "operator") });
    }
  }

  // A write that timed out may still land: the list is read again (src/lib/gl-node/rereads.ts).
  const reloadAfterTimeout = useEffectEvent(() => {
    if (session) void reload(session);
  });
  useEffect(() => subscribeToRereads(() => reloadAfterTimeout()), []);

  async function restart(current: OperatorSession, ledger: NodeLedger) {
    try {
      await restartLedger(current, ledger.name);
      toast({ variant: "success", title: `${shownName(ledger)} restarted` });
    } catch (error) {
      toast({ variant: "error", title: connectionErrorMessage(error, nodeUrl, "operator") });
    }
    await reload(current);
  }

  async function remove(current: OperatorSession, ledger: NodeLedger) {
    const confirmed = await requestConfirmation({
      title: `Remove ${shownName(ledger)} from this node?`,
      message: "It stops, and its folder moves aside on the server. Its other servers keep their copy.",
      confirmLabel: "Remove"
    });
    if (!confirmed) return;
    try {
      await removeLedger(current, ledger.name);
    } catch (error) {
      toast({ variant: "error", title: connectionErrorMessage(error, nodeUrl, "operator") });
    }
    await reload(current);
  }

  let body;
  if (availability === "checking") {
    body = <Skeleton className="h-24 w-full max-w-lg rounded" />;
  } else if (availability === "closed") {
    body = <ServerSideCreationHint nodeUrl={nodeUrl} compact={false} />;
  } else if (session === null) {
    body = (
      <KeyPrompt
        nodeUrl={nodeUrl}
        onOpened={(opened, list) => {
          setSession(opened);
          setLedgers(list);
        }}
      />
    );
  } else {
    const current = session;
    body = (
      <>
        <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
          <Button variant="secondary" onClick={() => setPanel({ kind: "join" })}>
            Join from an invitation
          </Button>
          <Button variant="secondary" onClick={() => setPanel({ kind: "accept" })}>
            Accept a reply
          </Button>
          <Button variant="primary" onClick={() => setPanel({ kind: "add" })}>
            Add company
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table style={columns.tableStyle} className={`${COLUMN_LINES} w-full min-w-[820px] table-fixed border-collapse`}>
            <colgroup>
              <col className="w-56" style={columns.columnStyle(0)} />
              <col  style={columns.columnStyle(1)} />
              <col className="w-64" style={columns.columnStyle(2)} />
              <col className="w-28" style={columns.columnStyle(3)} />
              <col className="w-20" style={columns.columnStyle(4)} />
            </colgroup>
            <thead className="border-b border-[var(--color-table-divider-strong)]">
              <tr>
                <th className={HEADER_CELL}>
                  Company
                  {columns.handle(0, "Company")}
                </th>
                <th className={HEADER_CELL}>
                  Status
                  {columns.handle(1, "Status")}
                </th>
                <th className={HEADER_CELL}>
                  Node id
                  {columns.handle(2, "Node id")}
                </th>
                <th className={HEADER_CELL}>
                  P2P port
                  {columns.handle(3, "P2P port")}
                </th>
                <th className={`${HEADER_CELL} text-right`}>
                  Action
                  {columns.handle(4, "Action")}
                </th>
              </tr>
            </thead>
            <tbody>
              {ledgers.map((ledger) => (
                <tr key={ledger.name} className="border-t border-[var(--color-table-divider)] hover:bg-[var(--color-table-row-hover)]">
                  <td className={`${CELL} text-[var(--color-text-global)]`}>
                    <span className="block truncate">{ledger.label ?? ledger.name}</span>
                    {ledger.label ? <span className="block truncate text-xs text-[var(--color-icon-secondary)]">{ledger.name}</span> : null}
                  </td>
                  <td className={CELL}>{ledger.served ? "Served" : <span className="text-[var(--color-negative)]">{`Not served: ${ledger.reason ?? ""}`}</span>}</td>
                  <td className={`${CELL} truncate font-mono text-xs`} title={ledger.nodeId ?? undefined}>
                    {ledger.nodeId ?? "—"}
                  </td>
                  <td className={CELL}>{ledger.listenPort ?? "—"}</td>
                  <td className={`${CELL} text-right`}>
                    <DropdownMenu
                      align="right"
                      items={[
                        { label: "Restart", onSelect: () => void restart(current, ledger) },
                        { label: "Invite a server", onSelect: () => setPanel({ kind: "invite", company: ledger.name, shown: shownName(ledger) }) },
                        // Its servers are read from the company itself, which answers only while it's served.
                        ...(ledger.served ? [{ label: "Name its servers", onSelect: () => setPanel({ kind: "name-servers", company: ledger.name, shown: shownName(ledger) }) }] : []),
                        { label: "Remove", onSelect: () => void remove(current, ledger) }
                      ]}
                      trigger={(attributes) => (
                        <button type="button" {...attributes} aria-label={`Actions, ${ledger.name}`} className="rounded p-1.5 text-[var(--color-icon-secondary)] hover:bg-[var(--color-action-passive-subtle-hover)] hover:text-[var(--color-text-global)]">
                          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {panel?.kind === "add" ? (
          <AddCompanyPanel
            session={current}
            onClose={() => setPanel(null)}
            onAdded={(company) => {
              keepCompany(company);
              setPanel(null);
              void reload(current);
            }}
          />
        ) : null}
        {panel?.kind === "invite" ? <InvitePanel session={current} company={panel.company} shownName={panel.shown} onClose={() => setPanel(null)} /> : null}
        {panel?.kind === "name-servers" ? <NameServersPanel session={current} company={panel.company} shownName={panel.shown} onClose={() => setPanel(null)} /> : null}
        {panel?.kind === "join" ? <JoinPanel session={current} onClose={() => setPanel(null)} onJoined={() => void reload(current)} /> : null}
        {panel?.kind === "accept" ? (
          <AcceptPanel
            session={current}
            onClose={() => setPanel(null)}
            onAccepted={() => {
              setPanel(null);
              void reload(current);
            }}
          />
        ) : null}
      </>
    );
  }

  return (
    <>
      <h1 className="mb-6 text-[32px] font-normal leading-10 text-[var(--color-text-global)]">Companies</h1>
      {body}
    </>
  );
}
