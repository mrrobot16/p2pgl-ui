import { readdirSync } from "node:fs";
import { basename } from "node:path";
import type { CodegenConfig } from "@graphql-codegen/cli";

// The API contract is gl-node's published schema, read from openledger-v2
// (never edited from here). Point OPENLEDGER_V2_PATH elsewhere if that repo
// is not beside this one. The generated files are committed, so building
// the app (on Vercel too) never needs openledger-v2: run `bun run codegen`
// after the schema or an operation changes.
const openledgerRepositoryPath = process.env.OPENLEDGER_V2_PATH ?? "../openledger-v2";

// documentMode "string": each operation is a typed string, sent as it is,
// so the app ships no GraphQL parser or printer.
const sharedConfig = {
  documentMode: "string",
  enumsAsTypes: true,
  useTypeImports: true,
  avoidOptionals: { field: true, inputValue: false, object: true, defaultValue: false },
  scalars: {
    Date: "string",
    Decimal: "string",
    TxId: "string"
  }
};

// typescript-operations writes the schema types the operations use (enums,
// inputs, scalars), so the full "typescript" plugin is not needed.
const plugins = ["typescript-operations", "typed-document-node"];

/**
 * One generated module per `.graphql` file (its operations and fragments,
 * `src/graphql/generated/<endpoint>/<file>.ts`), so a page ships only the
 * operations its screen imports: a module's documents are kept whole by the
 * bundler, used or not (2026-12-02: one module of every ledger operation
 * cost each ledger page about 1.5 KB of operations it never sends). No
 * fragment is shared between files; one that is would have to move with
 * what uses it.
 */
function perFile(endpoint: "ledger" | "node", schemaFile: string): CodegenConfig["generates"] {
  const folder = `src/graphql/${endpoint}`;
  return Object.fromEntries(
    readdirSync(folder)
      .filter((file) => file.endsWith(".graphql"))
      .sort()
      .map((file) => [
        `src/graphql/generated/${endpoint}/${basename(file, ".graphql")}.ts`,
        { schema: `${openledgerRepositoryPath}/docs/api/${schemaFile}`, documents: `${folder}/${file}`, plugins, config: sharedConfig }
      ])
  );
}

const config: CodegenConfig = {
  overwrite: true,
  generates: { ...perFile("ledger", "schema.graphql"), ...perFile("node", "node-schema.graphql") }
};

export default config;
