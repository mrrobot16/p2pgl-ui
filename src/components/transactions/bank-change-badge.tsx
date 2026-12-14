import { Badge } from "@/components/ui/badge";
import { Tooltip } from "@/components/ui/tooltip";
import { bankChangeBadge, type BankChange } from "@/lib/transactions/bank-change";

/**
 * *Changed by bank* or *Removed by bank* on a register row and a *Posted*
 * row (docs/parity/editing.md, part 1b), its tooltip saying what the bank
 * has now; focusable, so the tooltip shows from the keyboard too.
 */
export function BankChangeBadge({ change, className }: { change: BankChange; className?: string }) {
  const { label, tooltip } = bankChangeBadge(change);
  return (
    <span className={className}>
      <Tooltip label={tooltip}>
        <Badge variant={change.kind === "REMOVED" ? "danger" : "warning"} size="sm" tabIndex={0} className="whitespace-nowrap">
          {label}
        </Badge>
      </Tooltip>
    </span>
  );
}
