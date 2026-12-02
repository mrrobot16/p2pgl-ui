"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/input-field";
import { RadioGroup } from "@/components/ui/radio-group";
import { SidePanel } from "@/components/ui/side-panel";
import { useToast } from "@/components/ui/toast/toast-context";
import type { AccessRole } from "@/graphql/generated/ledger/grant-access";
import { ROLES, type Person } from "@/lib/people/people";

/** What the panel is open for. */
export type PanelMode =
  | { kind: "add" }
  | { kind: "rename"; person: Person }
  | { kind: "role"; person: Person }
  /** `added`: a new person, said in a toast once the panel closes, so nothing covers the key while it's shown. */
  | { kind: "key"; name: string; key: string; added: boolean; own?: boolean };

/** What a form sends: the fields it has. */
export type PanelChange = { name: string; role: AccessRole; expires: string | null };

type PersonPanelProperties = {
  mode: Exclude<PanelMode, { kind: "key" }>;
  onClose: () => void;
  /** Sends the change; resolves with null when done, else what to say in the panel. */
  onSave: (change: PanelChange) => Promise<string | null>;
};

const TITLES = { add: "Add user", rename: "Rename", role: "Change role or expiry" } as const;

/**
 * The old app's side panel for a person (docs/parity/people.md): *Add
 * user* (name, role, expiry), *Rename* (name), *Change role or expiry*.
 */
export function PersonPanel({ mode, onClose, onSave }: PersonPanelProperties) {
  const person = mode.kind === "add" ? null : mode.person;
  const [name, setName] = useState(person?.name ?? "");
  const [role, setRole] = useState<AccessRole>(person?.role ?? "WRITE");
  const [expires, setExpires] = useState(person?.expires ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setSaving(true);
    setError(null);
    const refused = await onSave({ name: name.trim(), role, expires: expires === "" ? null : expires });
    setSaving(false);
    if (refused !== null) setError(refused);
  }

  return (
    <SidePanel
      open
      onClose={onClose}
      title={TITLES[mode.kind]}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void save()} disabled={saving || (mode.kind !== "role" && name.trim() === "")}>
            {saving ? "Saving..." : "Save"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {mode.kind === "role" ? (
          <p className="text-sm font-semibold text-[var(--color-text-global)]">{mode.person.name}</p>
        ) : (
          <InputField label="Name" value={name} onChange={(event) => setName(event.target.value)} />
        )}
        {mode.kind === "rename" ? null : (
          <>
            <RadioGroup label="Role" value={role} onChange={(value) => setRole(value as AccessRole)} options={ROLES.map((each) => ({ value: each.value, label: each.label, description: each.description }))} />
            <div className="w-48">
              <InputField label="Key expires" type="date" value={expires} onChange={(event) => setExpires(event.target.value)} />
            </div>
          </>
        )}
        {error ? (
          <p role="alert" className="text-sm text-[var(--color-negative)]">
            {error}
          </p>
        ) : null}
      </div>
    </SidePanel>
  );
}

/** The key a grant gave, shown this once, with *Copy* (docs/parity/people.md). */
export function KeyPanel({ name, personKey, onClose }: { name: string; personKey: string; onClose: () => void }) {
  const { toast } = useToast();
  async function copy() {
    try {
      await navigator.clipboard.writeText(personKey);
      toast({ variant: "success", title: "Key copied" });
    } catch {
      toast({ variant: "error", title: "Couldn't copy the key", description: "Select it and copy it by hand." });
    }
  }
  return (
    <SidePanel
      open
      onClose={onClose}
      title={`${name}'s key`}
      footer={
        <Button variant="primary" onClick={onClose}>
          Done
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <code aria-label={`${name}'s key`} className="min-w-0 flex-1 select-all break-all rounded border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-accent)] px-3 py-2 font-mono text-sm text-[var(--color-text-global)]">
            {personKey}
          </code>
          <Button variant="secondary" onClick={() => void copy()}>
            Copy
          </Button>
        </div>
        <p className="text-sm text-[var(--color-text-primary)]">{`Copy it now: it won't be shown again. Send it to ${name} safely; they sign in with it.`}</p>
      </div>
    </SidePanel>
  );
}
