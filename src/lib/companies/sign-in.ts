import { MeDocument } from "@/graphql/generated/ledger/me";
import { companyInputProblems, hasProblems, makeCompany, type Company, type CompanyInput, type FieldErrors } from "@/lib/companies/company";
import { connectionErrorMessage, NO_SUCH_COMPANY_MESSAGE } from "@/lib/companies/connection-messages";
import { companyWithKeyHolder } from "@/lib/companies/company-store";
import { keyHolderFrom } from "@/lib/companies/key-holder";
import { GlNodeError, ledgerEndpointUrl, requestGraphql } from "@/lib/gl-node/client";

export type SignInResult = { ok: true; company: Company } | { ok: false; fieldErrors: FieldErrors; message: string | null };

/**
 * Checks a company's node, name and key by asking `me` (any key may), and
 * returns the company to remember with who the key is. This is the one place
 * sign-in happens: when gl-node gains email and password (entry 013), the
 * form changes and this function's body changes; the screens behind it
 * don't.
 */
export async function signIn(input: CompanyInput, fetchImplementation: typeof fetch = fetch): Promise<SignInResult> {
  const fieldErrors = companyInputProblems(input);
  if (hasProblems(fieldErrors)) return { ok: false, fieldErrors, message: null };

  const company = makeCompany(input);
  try {
    const answer = await requestGraphql({ url: ledgerEndpointUrl(company.nodeUrl, company.ledgerName), apiKey: company.apiKey }, MeDocument, undefined, fetchImplementation);
    return { ok: true, company: companyWithKeyHolder(company, keyHolderFrom(answer.me)) };
  } catch (error) {
    // With the operator key, the node says when there's no such company; it
    // belongs under the company's name.
    if (error instanceof GlNodeError && error.code === "NO_SUCH_LEDGER") {
      return { ok: false, fieldErrors: { ledgerName: NO_SUCH_COMPANY_MESSAGE }, message: null };
    }
    return { ok: false, fieldErrors: {}, message: connectionErrorMessage(error, company.nodeUrl) };
  }
}
