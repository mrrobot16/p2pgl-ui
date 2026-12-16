"use client";

import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/input-field";
import { Select } from "@/components/ui/select";
import { SidePanel } from "@/components/ui/side-panel";
import { WriteProjectDocument, type WriteProjectMutationVariables } from "@/graphql/generated/ledger/projects";
import { PROJECT_DEFINITION, projectIdentifier, projectMetadata, projectNameProblem } from "@/lib/projects/project-edits";
import { NEW_PROJECT_STATUS, PROJECT_STATUSES, type Project, type ProjectStatus } from "@/lib/projects/projects";
import { todayIsoDate } from "@/lib/reports/dates";

type ProjectPanelProperties = {
  /** The project to edit, or null for a new one. */
  project: Project | null;
  /** A new one's name to start with: what was typed in a picker's *+ Add new*. */
  name?: string;
  projects: readonly Project[];
  send: (operation: string, variables: WriteProjectMutationVariables) => Promise<void>;
  describe: (error: unknown) => string;
  onClose: () => void;
  /** With the project as it now is. */
  onSaved: (message: string, saved: Project) => void;
};

/** *New project* and *Edit project* (docs/parity/projects.md): its name and status, saved as a record in the books. */
export function ProjectPanel({ project, name: startingName = "", projects, send, describe, onClose, onSaved }: ProjectPanelProperties) {
  const [name, setName] = useState(project?.name ?? startingName);
  const [status, setStatus] = useState<ProjectStatus>(project?.status ?? NEW_PROJECT_STATUS);
  const [nameProblem, setNameProblem] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const identifier = project?.identifier ?? projectIdentifier(name, projects);

  async function save(event?: FormEvent) {
    event?.preventDefault();
    if (saving) return;
    const problem = projectNameProblem(name, projects, project);
    setNameProblem(problem);
    setRefusal(null);
    if (problem !== null) return;
    const metadata = projectMetadata(project, { name, status });
    if (metadata === null) {
      onClose();
      return;
    }
    setSaving(true);
    try {
      await send(WriteProjectDocument.toString(), { identifier, date: todayIsoDate(), metadata, first: projects.length === 0, definition: PROJECT_DEFINITION });
      onSaved(project === null ? `${name.trim()} created` : "Changes saved", { identifier, name: name.trim(), status });
    } catch (error) {
      setRefusal(describe(error));
      setSaving(false);
    }
  }

  return (
    <SidePanel
      open
      onClose={onClose}
      title={project === null ? "New project" : "Edit project"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void save()} disabled={saving}>
            {saving ? "Saving..." : project === null ? "Save" : "Save changes"}
          </Button>
        </>
      }
    >
      <form onSubmit={(event) => void save(event)} className="flex flex-col gap-5">
        <InputField
          label="Project name*"
          autoFocus
          value={name}
          error={nameProblem ?? undefined}
          hint={project === null && name.trim() === "" ? undefined : `In the books as ${identifier}. ${project === null ? "You can change the name later; the books keep this one." : "A new name shows on every screen; the books keep this one."}`}
          onChange={(event) => {
            setName(event.target.value);
            setNameProblem(null);
          }}
        />
        <Select label="Status" value={status} onChange={(value) => setStatus(value as ProjectStatus)} options={[...PROJECT_STATUSES]} placeholder="Select a status" allowCustomValue={false} showCheckmark />
        {refusal === null ? null : (
          <p role="alert" className="text-sm text-[var(--color-negative)]">
            {refusal}
          </p>
        )}
        {/* Enter in the name saves, as the button in the footer does. */}
        <button type="submit" hidden />
      </form>
    </SidePanel>
  );
}
