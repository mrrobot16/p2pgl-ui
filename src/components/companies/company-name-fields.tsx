"use client";

import { useState } from "react";

import type { FieldSize } from "@/components/ui/field-styles";
import { InputField } from "@/components/ui/input-field";
import { companyIdFrom, type FieldErrors } from "@/lib/companies/company";

export type CompanyNameDraft = {
  label: string;
  ledgerName: string;
  setLabel: (label: string) => void;
  setLedgerName: (ledgerName: string) => void;
};

/** A new company's name and ID: the ID follows the name as it's typed, until it's edited by hand. */
export function useCompanyNameDraft(): CompanyNameDraft {
  const [label, setLabel] = useState("");
  const [typedLedgerName, setTypedLedgerName] = useState<string | null>(null);
  return { label, ledgerName: typedLedgerName ?? companyIdFrom(label), setLabel, setLedgerName: setTypedLedgerName };
}

type CompanyNameFieldsProperties = {
  draft: CompanyNameDraft;
  fieldErrors: FieldErrors;
  size?: FieldSize;
  busy?: boolean;
  /** Without hints: the company picker's small form. */
  compact?: boolean;
};

/** *Company name* and *Company ID* (docs/parity/company-label.md), for Create company and Add company. */
export function CompanyNameFields({ draft, fieldErrors, size = "md", busy = false, compact = false }: CompanyNameFieldsProperties) {
  return (
    <>
      <InputField
        label="Company name"
        size={size}
        autoComplete="organization"
        placeholder="Acme Books, LLC"
        disabled={busy}
        value={draft.label}
        error={fieldErrors.label}
        onChange={(event) => draft.setLabel(event.target.value)}
      />
      <InputField
        label="Company ID"
        size={size}
        autoComplete="off"
        spellCheck={false}
        placeholder="acme-books-llc"
        hint={compact ? undefined : "Lowercase letters, digits and hyphens. It's in the company's address and can't be changed."}
        disabled={busy}
        value={draft.ledgerName}
        error={fieldErrors.ledgerName}
        onChange={(event) => draft.setLedgerName(event.target.value)}
      />
    </>
  );
}
