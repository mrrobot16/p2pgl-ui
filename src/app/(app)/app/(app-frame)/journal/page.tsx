import type { Metadata } from "next";

import { JournalEntryStart } from "@/components/transactions/journal-entry-start";

export const metadata: Metadata = {
  title: "Journal Entry"
};

// The old app's address for the form, full screen over the app; `?reverse=<txid>` starts it as that entry's reversal, `?edit=<txid>` opens a saved one to change.
export default function JournalEntryPage() {
  return <JournalEntryStart />;
}
