import { UpdateAccountDocument } from "@/graphql/generated/ledger/accounts";
import type { LedgerAsk } from "@/lib/accounts/account-changes";
import type { BatchChange } from "@/lib/accounts/batch-names";
import { ACCOUNT_METADATA_KEYS } from "@/lib/accounts/metadata-keys";

// *Batch edit*'s save, apart from its checks: loaded when Save is pressed (the performance skill).

/** What saving did: the accounts renamed, and gl-node's words for the first that wasn't (the rest weren't sent). */
export type BatchSaved = { saved: string[]; error: string | null };

/** Sends the changes one at a time, in order, stopping at the first that fails. */
export async function saveBatchNames(changes: readonly BatchChange[], ask: LedgerAsk, describe: (error: unknown) => string): Promise<BatchSaved> {
  const saved: string[] = [];
  for (const change of changes) {
    try {
      await ask(UpdateAccountDocument.toString(), { name: change.name, metadata: [{ key: ACCOUNT_METADATA_KEYS.name, value: change.typed }] });
    } catch (error) {
      return { saved, error: describe(error) };
    }
    saved.push(change.name);
  }
  return { saved, error: null };
}
