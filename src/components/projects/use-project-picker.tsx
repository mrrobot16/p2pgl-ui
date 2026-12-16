"use client";

import dynamic from "next/dynamic";
import { useState, type ReactNode } from "react";

import { useToast } from "@/components/ui/toast/toast-context";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { useAllows } from "@/lib/companies/use-key-holder";
import { sendLedgerRequests } from "@/lib/gl-node/use-ledger-query";
import type { Project } from "@/lib/projects/projects";

// *New project*, opened from a project picker's *+ Add new*: its code waits for the click.
const ProjectPanel = dynamic(() => import("@/components/projects/project-panel").then((loaded) => loaded.ProjectPanel), { ssr: false });

/** A picker's *+ Add new*: the name typed, and where the new project's id goes. */
export type AddProject = (name: string, choose: (identifier: string) => void) => void;

/**
 * The projects a screen's pickers offer (docs/parity/projects.md, parts 4
 * and 5: a waiting bank transaction, the register's row): the company's
 * (`listed`, null until the screen's request is in), with those added from
 * here until the screen has them; *+ Add new* for a key that can write
 * records, and the panel it opens, to render.
 */
export function useProjectPicker(listed: readonly Project[] | null, onChanged: () => void): { projects: readonly Project[] | null; addProject: AddProject | undefined; panel: ReactNode } {
  const { active } = useCompanies();
  const allows = useAllows();
  const { toast } = useToast();
  const [adding, setAdding] = useState<{ name: string; choose: (identifier: string) => void } | null>(null);
  const [added, setAdded] = useState<readonly Project[]>([]);
  const projects = listed === null ? null : [...listed, ...added.filter((each) => !listed.some((project) => project.identifier === each.identifier))];
  const panel =
    adding !== null && projects !== null ? (
      <ProjectPanel
        project={null}
        name={adding.name}
        projects={projects}
        send={async (operation, variables) => {
          if (!active) throw new Error("No company is open.");
          await sendLedgerRequests(active, [{ operation, variables }], new AbortController().signal);
        }}
        describe={(problem) => connectionErrorMessage(problem, active?.nodeUrl ?? "")}
        onClose={() => setAdding(null)}
        onSaved={(message, saved) => {
          adding.choose(saved.identifier);
          setAdded((current) => [...current, saved]);
          setAdding(null);
          toast({ variant: "success", title: message });
          onChanged();
        }}
      />
    ) : null;
  return { projects, addProject: allows("writeRecord") ? (name, choose) => setAdding({ name, choose }) : undefined, panel };
}
