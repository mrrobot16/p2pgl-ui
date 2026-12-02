import type { Metadata } from "next";

import { JournalEntryForm } from "@/components/transactions/journal-entry-form";

export const metadata: Metadata = {
  title: "Journal Entry"
};

// The old app's address for the form, full screen over the app.
export default function JournalEntryPage() {
  return <JournalEntryForm />;
}
