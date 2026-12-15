"use client";

import { useState } from "react";

import { BankDeleteQuestion } from "@/components/transactions/bank-delete-question";
import { useDeleteSeveral } from "@/components/transactions/use-delete-several";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { BAR_BUTTON, SelectionBar } from "@/components/ui/selection-bar";
import type { AccountNames } from "@/lib/accounts/account-display";
import { bankEntriesAmong, severalQuestion, type TickedEntry } from "@/lib/transactions/delete-several";

type TickedDeleteProperties = {
  /** The entries ticked on the page shown, each once (100 at most: a page). */
  entries: readonly TickedEntry[];
  names: AccountNames;
  onUntick: (txids: string[]) => void;
  onClear: () => void;
};

/**
 * *Delete* for the entries ticked in the register or the Transactions list
 * (docs/parity/editing.md, part 4), in the bar at the bottom: asks first,
 * and with any from the bank, where all of those go. Loaded with the
 * first tick; those gl-node refused stay ticked.
 */
export function TickedDelete({ entries, names, onUntick, onClear }: TickedDeleteProperties) {
  const several = useDeleteSeveral({ kind: "delete", names, onDeleted: onUntick });
  const [looking, setLooking] = useState(false);
  const [asking, setAsking] = useState<{ entries: readonly TickedEntry[]; fromBank: ReadonlySet<string>; bankNotConnected: boolean } | null>(null);

  async function start() {
    setLooking(true);
    let fromBank: Awaited<ReturnType<typeof bankEntriesAmong>>;
    try {
      fromBank = await bankEntriesAmong(several.ask, entries);
    } catch (error) {
      several.sayError(error);
      return;
    } finally {
      setLooking(false);
    }
    // A withdrawn one can't go back to Pending, whatever is chosen.
    const choosing = [...fromBank].filter(([, { withdrawn }]) => !withdrawn).map(([txid]) => txid);
    if (choosing.length > 0) {
      setAsking({ entries, fromBank: new Set(choosing), bankNotConnected: choosing.every((txid) => several.notConnected.has(txid)) });
    } else if (await requestConfirmation({ ...severalQuestion(entries.length), confirmLabel: "Delete" })) {
      await several.send(entries);
    }
  }

  return (
    <>
      {entries.length > 0 ? (
        <>
          {/* Room under the list for the bar over it. */}
          <div className="h-20" aria-hidden="true" />
          <SelectionBar label={`${entries.length} ${entries.length === 1 ? "transaction" : "transactions"}`} onClear={onClear}>
            <button type="button" disabled={looking || several.sending} onClick={() => void start()} className={BAR_BUTTON}>
              {several.sending ? "Deleting…" : "Delete"}
            </button>
          </SelectionBar>
        </>
      ) : null}
      {asking !== null ? (
        <BankDeleteQuestion
          question={severalQuestion(asking.entries.length)}
          bankNotConnected={asking.bankNotConnected}
          onAnswer={(choice) => {
            setAsking(null);
            if (choice !== null) void several.send(asking.entries, choice === "exclude" ? asking.fromBank : undefined);
          }}
        />
      ) : null}
      {several.refused}
    </>
  );
}
