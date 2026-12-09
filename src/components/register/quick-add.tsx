import { ChevronDown } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { entryTypeLabel, type RegisterEntryType } from "@/lib/register/entry-types";

type QuickAddProperties = {
  /** The button's own type, then the menu's (`quickAddTypes`). */
  types: readonly [RegisterEntryType, ...RegisterEntryType[]];
  onAdd: (type: RegisterEntryType) => void;
  onJournal: () => void;
};

/** The old app's *+ Expense* ▾ (docs/parity/bank-transactions.md, *Quick-add*), on Bank Transactions and the registers. */
export function QuickAdd({ types: [first, ...others], onAdd, onJournal }: QuickAddProperties) {
  return (
    <div className="flex items-center">
      <Button variant="secondary" onClick={() => onAdd(first)} className="!rounded-r-none">
        {`+ ${entryTypeLabel(first)}`}
      </Button>
      <DropdownMenu
        align="right"
        items={[...others.map((type) => ({ label: `+ ${entryTypeLabel(type)}`, onSelect: () => onAdd(type) })), { label: "+ Journal", onSelect: onJournal }]}
        trigger={(attributes) => (
          <Button {...attributes} variant="secondary" aria-label="More quick-add options" className="!min-w-0 !rounded-l-none border-l-0 px-2">
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
      />
    </div>
  );
}
