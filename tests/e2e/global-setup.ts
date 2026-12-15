import { BANK_BOOKS, BANK_COMPANIES_VARIABLE, createBankCompanies, enablePlaid, plaidSandboxCredentials } from "@tests/e2e/bank-companies";
import { createCompanyOnNode } from "@tests/e2e/companies";
import { startGlNode } from "@tests/e2e/gl-node-harness";
import { CHECKS_BOOKS, LARGE_ENTRY_COUNT, SEEDED_COMPANIES_VARIABLE, largeBooks, manyPayeesBooks, SMALL_BOOKS, writeBooks } from "@tests/e2e/seeded-books";
import { APP_ORIGIN } from "@tests/e2e/settings";

// One gl-node for the whole run. Its URL and operator key reach the test
// workers through the environment, which they inherit from this process.
// Four companies are seeded through their `.bean` before any test starts:
// the small one with known figures, the large one for the speed budgets,
// one with a failing balance assertion and one with 1,001 payees.
// With Plaid's sandbox credentials in `.env`, the bank companies are made
// too, with Plaid turned on (tests/e2e/bank-companies.ts).
export default async function globalSetup(): Promise<() => Promise<void>> {
  const plaid = plaidSandboxCredentials();
  const node = await startGlNode({ allowedOrigins: [APP_ORIGIN], plaid });
  process.env.E2E_GL_NODE_URL = node.url;
  process.env.E2E_GL_NODE_OPERATOR_KEY = node.operatorKey;
  process.env.E2E_GL_NODE_DATA_DIRECTORY = node.dataDirectory;

  const small = await createCompanyOnNode({ ledgerName: "seeded-small", role: "READ" });
  const large = await createCompanyOnNode({ ledgerName: "seeded-large", role: "READ" });
  const checks = await createCompanyOnNode({ ledgerName: "seeded-checks", role: "READ" });
  const payees = await createCompanyOnNode({ ledgerName: "seeded-payees", role: "READ" });
  const banks = plaid ? await createBankCompanies() : null;
  await node.restart(async () => {
    await writeBooks(node.dataDirectory, small.ledgerName, SMALL_BOOKS);
    await writeBooks(node.dataDirectory, large.ledgerName, largeBooks(LARGE_ENTRY_COUNT));
    await writeBooks(node.dataDirectory, checks.ledgerName, CHECKS_BOOKS);
    await writeBooks(node.dataDirectory, payees.ledgerName, manyPayeesBooks());
    for (const company of Object.values(banks ?? {})) {
      await writeBooks(node.dataDirectory, company.admin.ledgerName, BANK_BOOKS);
      await enablePlaid(node.dataDirectory, company.admin.ledgerName);
    }
  });
  process.env[SEEDED_COMPANIES_VARIABLE] = JSON.stringify({ small, large, checks, payees });
  if (banks) process.env[BANK_COMPANIES_VARIABLE] = JSON.stringify(banks);
  else console.log("Plaid's sandbox credentials aren't in .env (E2E_PLAID_CLIENT_ID, E2E_PLAID_SECRET): the bank tests are skipped.");
  return node.stop;
}
