// The Journal Entry page's two forms, in one module loaded on demand: a new
// entry's and an edit's share most of their code, so they come as one
// chunk. Two chunks of their own split the pages' shared chunk (measured
// 2026-12-14: every page +1.1 KB).
export { JournalEntryEdit } from "@/components/transactions/journal-entry-edit";
export { JournalEntryForm } from "@/components/transactions/journal-entry-form";
