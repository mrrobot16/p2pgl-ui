"use client";

import type { ComponentProps } from "react";

import { EditRow } from "@/components/register/edit-row";
import { EntryRow } from "@/components/register/entry-row";

type RegisterEntryRowProperties = ({ kind: "add" } & ComponentProps<typeof EntryRow>) | ({ kind: "edit" } & ComponentProps<typeof EditRow>);

/** The register's own row, to add a transaction or edit one, loaded with the first click: they share their fields, so they come as one chunk. */
export function RegisterEntryRow(properties: RegisterEntryRowProperties) {
  return properties.kind === "add" ? <EntryRow {...properties} /> : <EditRow {...properties} />;
}
