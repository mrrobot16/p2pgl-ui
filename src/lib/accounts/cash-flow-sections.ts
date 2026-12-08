import type { AccountTypeKey } from "@/lib/accounts/account-types";

/**
 * Where an account shows on the Statement of Cash Flows, kept in its
 * `ui-cash-flow` (docs/parity/cash-flows.md). gl-node reads these values:
 * don't rename one without telling the gl-node session.
 */
export const CASH_FLOW_SECTIONS = [
  { value: "cash", label: "Cash" },
  { value: "operating", label: "Operating" },
  { value: "investing", label: "Investing" },
  { value: "financing", label: "Financing" }
] as const;

export type CashFlowSection = (typeof CASH_FLOW_SECTIONS)[number]["value"];

/** gl-node's rule (QuickBooks') for an account with a type and no choice of its own; the profit and loss types have no section. */
const SECTION_BY_TYPE: Readonly<Partial<Record<AccountTypeKey, CashFlowSection>>> = {
  bank: "cash",
  "accounts-receivable": "operating",
  "other-current-asset": "operating",
  "fixed-asset": "investing",
  "other-asset": "investing",
  "credit-card": "operating",
  "accounts-payable": "operating",
  "other-current-liability": "operating",
  "long-term-liability": "financing",
  equity: "financing"
};

/** A section by its stored value; null for none, or a value gl-node doesn't know either. */
export function cashFlowSection(value: string | null | undefined): CashFlowSection | null {
  return CASH_FLOW_SECTIONS.find((section) => section.value === value)?.value ?? null;
}

/** *Automatic*, naming the section the type gives; without a type it can depend on the bank connected to the account. */
export function automaticLabel(type: AccountTypeKey | null): string {
  const given = type === null ? undefined : SECTION_BY_TYPE[type];
  const section = CASH_FLOW_SECTIONS.find((each) => each.value === given);
  return section ? `Automatic (${section.label})` : "Automatic";
}
