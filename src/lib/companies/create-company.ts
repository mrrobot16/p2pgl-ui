import { GrantAccessDocument } from "@/graphql/generated/ledger/grant-access";
import { MeDocument } from "@/graphql/generated/ledger/me";
import { AddLedgerDocument } from "@/graphql/generated/node/add-ledger";
import { companyInputProblems, hasProblems, labelProblem, makeCompany, type Company, type FieldErrors } from "@/lib/companies/company";
import { companyWithKeyHolder } from "@/lib/companies/company-store";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { keyHolderFrom, type KeyHolder } from "@/lib/companies/key-holder";
import { GlNodeError, ledgerEndpointUrl, nodeEndpointUrl, normalizeNodeUrl, requestGraphql } from "@/lib/gl-node/client";

/**
 * The UDP ports a new company's mesh may use: the installer's range
 * (openledger-v2 session, 2026-11-24). A later gl-node lets addLedger pick
 * from the node's own range, and this argument goes.
 */
export const NEW_MESH_PORTS = "4433-4532";

export type CreateCompanyInput = {
  nodeUrl: string;
  ledgerName: string;
  /** The node's operator key: used for this one creation, never stored. */
  operatorKey: string;
  /** The name the first person (an admin) is given on the new company. */
  personName: string;
  /** The Company name (its label): shown wherever the company is named. */
  label: string;
};

export type CreateCompanyResult = { ok: true; company: Company } | { ok: false; fieldErrors: FieldErrors; message: string | null };

export function createCompanyProblems(input: CreateCompanyInput): FieldErrors {
  const problems = companyInputProblems({ nodeUrl: input.nodeUrl, ledgerName: input.ledgerName, apiKey: input.operatorKey }, "node's operator key");
  if (input.personName.trim() === "") problems.personName = "Enter your name.";
  const nameProblem = labelProblem(input.label);
  if (nameProblem) problems.label = nameProblem;
  return problems;
}

/** Who the new key is; none when `me` can't be asked now (the app asks again when it opens the company). */
async function askKeyHolder(company: Company, fetchImplementation: typeof fetch): Promise<KeyHolder | null> {
  try {
    const answer = await requestGraphql({ url: ledgerEndpointUrl(company.nodeUrl, company.ledgerName), apiKey: company.apiKey }, MeDocument, undefined, fetchImplementation);
    return keyHolderFrom(answer.me);
  } catch {
    return null;
  }
}

/**
 * Creates a company on a node: `addLedger` on the node endpoint, then
 * `grantAccess` (admin, for the person creating it) on the new ledger, both
 * with the operator key. Returns the company with the person's own key; the
 * operator key is not kept anywhere.
 */
export async function createCompany(input: CreateCompanyInput, fetchImplementation: typeof fetch = fetch): Promise<CreateCompanyResult> {
  const fieldErrors = createCompanyProblems(input);
  if (hasProblems(fieldErrors)) return { ok: false, fieldErrors, message: null };

  const nodeUrl = normalizeNodeUrl(input.nodeUrl);
  const ledgerName = input.ledgerName.trim();
  const operatorEndpoint = { apiKey: input.operatorKey.trim() };

  try {
    const added = await requestGraphql(
      { ...operatorEndpoint, url: nodeEndpointUrl(nodeUrl) },
      AddLedgerDocument,
      { name: ledgerName, newMeshPorts: NEW_MESH_PORTS, label: input.label.trim() },
      fetchImplementation
    );
    if (!added.addLedger.served) {
      return { ok: false, fieldErrors: {}, message: `The node added ${ledgerName} but isn't serving it: ${added.addLedger.reason ?? "no reason given"}.` };
    }
  } catch (error) {
    if (error instanceof GlNodeError && error.code === "LEDGER_EXISTS") {
      return { ok: false, fieldErrors: { ledgerName: "A company with that ID already exists on this node." }, message: null };
    }
    // Nothing is made when gl-node refuses the name (`INVALID_INPUT`): its words, under the name.
    if (error instanceof GlNodeError && error.code === "INVALID_INPUT") {
      return { ok: false, fieldErrors: { label: error.message }, message: null };
    }
    return { ok: false, fieldErrors: {}, message: connectionErrorMessage(error, nodeUrl, "operator") };
  }

  try {
    const granted = await requestGraphql(
      { ...operatorEndpoint, url: ledgerEndpointUrl(nodeUrl, ledgerName) },
      GrantAccessDocument,
      { name: input.personName.trim(), role: "ADMIN" },
      fetchImplementation
    );
    const company = { ...makeCompany({ nodeUrl, ledgerName, apiKey: granted.grantAccess.key }), label: input.label.trim() };
    const keyHolder = await askKeyHolder(company, fetchImplementation);
    return { ok: true, company: keyHolder ? companyWithKeyHolder(company, keyHolder) : company };
  } catch (error) {
    // Never a silent half state: the ledger exists now, with no key for anyone.
    return {
      ok: false,
      fieldErrors: {},
      message: `${ledgerName} was created on the node, but its first key couldn't be made (${connectionErrorMessage(error, nodeUrl, "operator")}). The node's operator can issue one with: gl-node user --ledger ${ledgerName} add --name "${input.personName.trim()}" --role admin`
    };
  }
}
