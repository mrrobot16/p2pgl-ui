import { Skeleton } from "@/components/ui/skeleton";

/** A register row opened, to add or edit, while its code (and an edited entry) come: the row's colours at once, so the click shows. */
export function EntryRowWaiting() {
  return (
    <tr className="border-y-[3px] border-[var(--color-form-row-border)] bg-[var(--color-form-row-background)]" role="status" aria-label="Opening the row">
      <td colSpan={7} className="px-3.5 py-4">
        <Skeleton className="h-8 w-full rounded" />
      </td>
    </tr>
  );
}
