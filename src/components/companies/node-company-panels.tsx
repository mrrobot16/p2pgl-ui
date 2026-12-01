"use client";

import { useState, type FormEvent } from "react";

import { CompanyNameFields, useCompanyNameDraft } from "@/components/companies/company-name-fields";
import { NewKeyPanel } from "@/components/companies/new-key-panel";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/input-field";
import { SidePanel } from "@/components/ui/side-panel";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast/toast-context";
import type { Company } from "@/lib/companies/company";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { NEW_MESH_PORTS, createCompany } from "@/lib/companies/create-company";
import { acceptLedger, invitationAddress, inviteLedger, joinLedger, type OperatorSession } from "@/lib/companies/node-companies";

/** A line to hand to another server's operator, with *Copy*. */
function CopyLine({ label, text }: { label: string; text: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-[var(--color-text-primary)]">{label}</p>
      <div className="flex items-start gap-2">
        <textarea readOnly value={text} aria-label={label} rows={5} onFocus={(event) => event.target.select()} className="min-w-0 flex-1 resize-none break-all rounded border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-accent)] px-3 py-2 font-mono text-xs text-[var(--color-text-global)]" />
        <Button variant="secondary" size="sm" onClick={() => void copy()}>
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
    </div>
  );
}

function Refusal({ message }: { message: string | null }) {
  return message ? (
    <p role="alert" className="text-sm text-[var(--color-negative)]">
      {message}
    </p>
  ) : null;
}

type PanelBase = { session: OperatorSession; onClose: () => void };

/** *Add company*: a company and its first admin, whose key is shown once (Create company's flow and wording). */
export function AddCompanyPanel({ session, onClose, onAdded }: PanelBase & { onAdded: (company: Company) => void }) {
  const names = useCompanyNameDraft();
  const [personName, setPersonName] = useState("");
  const [errors, setErrors] = useState<{ ledgerName?: string; label?: string; personName?: string; message: string | null }>({ message: null });
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState<Company | null>(null);

  async function save(event?: FormEvent) {
    event?.preventDefault();
    setSaving(true);
    const result = await createCompany({ nodeUrl: session.nodeUrl, ledgerName: names.ledgerName, label: names.label, operatorKey: session.operatorKey, personName });
    setSaving(false);
    if (result.ok) setCreated(result.company);
    else setErrors({ ledgerName: result.fieldErrors.ledgerName, label: result.fieldErrors.label, personName: result.fieldErrors.personName, message: result.message ?? result.fieldErrors.apiKey ?? null });
  }

  return (
    <SidePanel
      open
      onClose={created ? () => onAdded(created) : onClose}
      title="Add company"
      footer={
        created ? null : (
          <>
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => void save()} disabled={saving}>
              {saving ? "Saving..." : "Save"}
            </Button>
          </>
        )
      }
    >
      {created ? (
        <NewKeyPanel companyName={created.label} apiKey={created.apiKey} onContinue={() => onAdded(created)} />
      ) : (
        <form onSubmit={(event) => void save(event)} className="flex flex-col gap-5">
          <CompanyNameFields draft={names} fieldErrors={errors} />
          <InputField label="Your name" value={personName} onChange={(event) => setPersonName(event.target.value)} error={errors.personName} />
          <Refusal message={errors.message} />
        </form>
      )}
    </SidePanel>
  );
}

/** *Invite a server to <company>*: an invitation line for the other server's operator. */
export function InvitePanel({ session, onClose, company, shownName }: PanelBase & { company: string; shownName: string }) {
  const [address, setAddress] = useState(invitationAddress(session.nodeUrl));
  const [invitation, setInvitation] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function invite() {
    setSaving(true);
    setRefusal(null);
    try {
      setInvitation(await inviteLedger(session, company, address.trim()));
    } catch (error) {
      setRefusal(connectionErrorMessage(error, session.nodeUrl, "operator"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <SidePanel
      open
      onClose={onClose}
      title={`Invite a server to ${shownName}`}
      footer={
        invitation ? (
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => void invite()} disabled={saving || address.trim() === ""}>
              Invite
            </Button>
          </>
        )
      }
    >
      <div className="flex flex-col gap-5">
        <InputField label="This server's address" value={address} onChange={(event) => setAddress(event.target.value)} disabled={invitation !== null} />
        {invitation ? <CopyLine label="Send this invitation to the other server's operator:" text={invitation} /> : null}
        <Refusal message={refusal} />
      </div>
    </SidePanel>
  );
}

/** *Join from an invitation*: this server joins the company; the reply goes back to the inviting server. */
export function JoinPanel({ session, onClose, onJoined }: PanelBase & { onJoined: () => void }) {
  const [invitation, setInvitation] = useState("");
  const [address, setAddress] = useState(invitationAddress(session.nodeUrl));
  const [ports, setPorts] = useState(NEW_MESH_PORTS);
  const [joined, setJoined] = useState<{ reply: string; trusts: string[] } | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function join() {
    setSaving(true);
    setRefusal(null);
    try {
      const result = await joinLedger(session, invitation.trim(), address.trim(), ports.trim());
      setJoined({ reply: result.reply, trusts: result.trusts });
      onJoined();
    } catch (error) {
      setRefusal(connectionErrorMessage(error, session.nodeUrl, "operator"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <SidePanel
      open
      onClose={onClose}
      title="Join from an invitation"
      footer={
        joined ? (
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => void join()} disabled={saving || invitation.trim() === "" || address.trim() === ""}>
              Join
            </Button>
          </>
        )
      }
    >
      {joined ? (
        <div className="flex flex-col gap-5">
          <CopyLine label="Send this reply back to the inviting server's operator:" text={joined.reply} />
          <div className="text-sm text-[var(--color-text-primary)]">
            <p>This server now trusts:</p>
            <ul className="mt-1 font-mono text-xs">
              {joined.trusts.map((nodeId) => (
                <li key={nodeId} className="break-all">
                  {nodeId}
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <Textarea label="Invitation" value={invitation} onChange={(event) => setInvitation(event.target.value)} rows={5} className="resize-none break-all font-mono text-xs" />
          <InputField label="This server's address" value={address} onChange={(event) => setAddress(event.target.value)} />
          <InputField label="P2P ports" value={ports} onChange={(event) => setPorts(event.target.value)} />
          <Refusal message={refusal} />
        </div>
      )}
    </SidePanel>
  );
}

/** *Accept a reply*: the server that joined from this node's invitation joins the company here too. */
export function AcceptPanel({ session, onClose, onAccepted }: PanelBase & { onAccepted: () => void }) {
  const { toast } = useToast();
  const [reply, setReply] = useState("");
  const [refusal, setRefusal] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function accept() {
    setSaving(true);
    setRefusal(null);
    try {
      const accepted = await acceptLedger(session, reply.trim());
      toast({ variant: "success", title: `${accepted.ledger.name}: ${accepted.address} joined` });
      onAccepted();
    } catch (error) {
      setRefusal(connectionErrorMessage(error, session.nodeUrl, "operator"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <SidePanel
      open
      onClose={onClose}
      title="Accept a reply"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void accept()} disabled={saving || reply.trim() === ""}>
            Accept
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Textarea label="Reply" value={reply} onChange={(event) => setReply(event.target.value)} rows={5} className="resize-none break-all font-mono text-xs" />
        <Refusal message={refusal} />
      </div>
    </SidePanel>
  );
}
