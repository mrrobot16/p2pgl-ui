"use client";

import { useEffect, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/input-field";
import { RetryButton } from "@/components/ui/retry-button";
import { SidePanel } from "@/components/ui/side-panel";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast/toast-context";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import type { OperatorSession } from "@/lib/companies/node-companies";
import { companyPeers, detailsChanged, peerDraft, savePeerDetails, type CompanyPeer, type PeerDraft } from "@/lib/companies/peer-details";
import { connectionWord, shortNodeId } from "@/lib/node-status/peers";

type NameServersPanelProperties = {
  session: OperatorSession;
  /** The company's ID, and the name it shows. */
  company: string;
  shownName: string;
  onClose: () => void;
};

/** One server's two boxes, under what tells it apart: its id, whether it's connected, its network address. */
function ServerFields({ peer, draft, refusal, onChange }: { peer: CompanyPeer; draft: PeerDraft; refusal: string | undefined; onChange: (draft: PeerDraft) => void }) {
  const shortId = shortNodeId(peer.id);
  return (
    <fieldset className="flex flex-col gap-3 border-b border-[var(--color-divider-tertiary)] pb-5 last:border-b-0">
      <legend className="mb-2 text-sm text-[var(--color-text-primary)]" title={peer.id}>
        <span className="font-mono text-[var(--color-text-global)]">{shortId}</span>
        {` · ${connectionWord(peer.connected)}`}
        {peer.addresses.map((address) => (
          <span key={address} className="block font-mono text-xs text-[var(--color-icon-secondary)]">
            {address}
          </span>
        ))}
      </legend>
      <InputField label="Name" value={draft.name} onChange={(event) => onChange({ ...draft, name: event.target.value })} />
      <InputField label="Web address" placeholder="https://" value={draft.webAddress} onChange={(event) => onChange({ ...draft, webAddress: event.target.value })} />
      {refusal ? (
        <p role="alert" className="text-sm text-[var(--color-negative)]">
          {refusal}
        </p>
      ) : null}
    </fieldset>
  );
}

/**
 * *Name its servers* (docs/parity/companies-screen.md): what this server
 * calls the company's other servers, and where their APIs are. *Save*
 * sends only those changed, one call each; one refused keeps the panel
 * open, and the ones saved aren't sent again.
 */
export function NameServersPanel({ session, company, shownName, onClose }: NameServersPanelProperties) {
  const { toast } = useToast();
  const [attempt, setAttempt] = useState(0);
  const [peers, setPeers] = useState<readonly CompanyPeer[] | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  // What's typed, by node id; a server not typed in keeps what's set.
  const [drafts, setDrafts] = useState<ReadonlyMap<string, PeerDraft>>(new Map());
  const [refusals, setRefusals] = useState<ReadonlyMap<string, string>>(new Map());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let wanted = true;
    companyPeers(session, company).then(
      (found) => {
        if (wanted) setPeers(found);
      },
      (error: unknown) => {
        if (wanted) setFailure(error);
      }
    );
    return () => {
      wanted = false;
    };
  }, [session, company, attempt]);

  const draftOf = (peer: CompanyPeer) => drafts.get(peer.id) ?? peerDraft(peer);
  const changed = (peers ?? []).filter((peer) => detailsChanged(peer, draftOf(peer)));

  async function save(event?: FormEvent) {
    event?.preventDefault();
    if (peers === null || saving || changed.length === 0) return;
    setSaving(true);
    const saved = new Map<string, CompanyPeer>();
    const refused = new Map<string, string>();
    for (const peer of changed) {
      try {
        saved.set(peer.id, { ...peer, ...(await savePeerDetails(session, company, peer.id, draftOf(peer))) });
      } catch (error) {
        refused.set(peer.id, connectionErrorMessage(error, session.nodeUrl, "operator"));
      }
    }
    setSaving(false);
    if (refused.size === 0) {
      toast({ variant: "success", title: "Servers named" });
      onClose();
      return;
    }
    setPeers(peers.map((peer) => saved.get(peer.id) ?? peer));
    setRefusals(refused);
  }

  return (
    <SidePanel
      open
      onClose={onClose}
      title={`Name the servers of ${shownName}`}
      footer={
        peers !== null && peers.length === 0 ? (
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => void save()} disabled={saving || changed.length === 0}>
              {saving ? "Saving..." : "Save"}
            </Button>
          </>
        )
      }
    >
      {failure !== null ? (
        <div role="alert" className="flex flex-col items-start gap-3 text-sm text-[var(--color-negative)]">
          {connectionErrorMessage(failure, session.nodeUrl, "operator")}
          <RetryButton
            error={failure}
            onRetry={() => {
              setFailure(null);
              setAttempt((current) => current + 1);
            }}
          />
        </div>
      ) : peers === null ? (
        <Skeleton className="h-24 w-full rounded" />
      ) : peers.length === 0 ? (
        <p className="text-sm text-[var(--color-text-primary)]">This company has no other servers.</p>
      ) : (
        <form onSubmit={(event) => void save(event)} className="flex flex-col gap-5">
          {/* Enter in a box saves, as the button in the footer does. */}
          <button type="submit" hidden />
          <p className="text-sm text-[var(--color-text-primary)]">Each server keeps its own names: the others don&apos;t see these.</p>
          {peers.map((peer) => (
            <ServerFields key={peer.id} peer={peer} draft={draftOf(peer)} refusal={refusals.get(peer.id)} onChange={(draft) => setDrafts((current) => new Map(current).set(peer.id, draft))} />
          ))}
        </form>
      )}
    </SidePanel>
  );
}
