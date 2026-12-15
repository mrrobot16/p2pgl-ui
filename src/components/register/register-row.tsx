"use client";

import dynamic from "next/dynamic";

import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import type { RegisterQuery } from "@/graphql/generated/ledger/register";
import type { AccountNames } from "@/lib/accounts/account-display";
import { formatAmount } from "@/lib/money/format-amount";
import { shownEntryType } from "@/lib/register/entry-types";
import { amountCell, shownBalance } from "@/lib/register/register";
import { formatShortDate } from "@/lib/reports/dates";
import { entryReference } from "@/lib/transactions/entry-metadata";
import { accountTitle, entryRowName, otherAccountCell } from "@/lib/transactions/transaction-rows";

// Few registers have a row the bank changed: its badge and tooltip come with the first (the performance skill).
const BankChangeBadge = dynamic(() => import("@/components/transactions/bank-change-badge").then((loaded) => loaded.BankChangeBadge), { ssr: false });

export const CELL = "px-[10px] py-1.5 align-top text-sm leading-[21px]";

export type RegisterRow = RegisterQuery["registerPage"]["rows"][number];

/** Amounts over one another, one per currency. */
export function BalanceLines({ amounts }: { amounts: readonly { number: string; currency: string }[] }) {
  return (
    <>
      {amounts.map((amount) => (
        <span key={amount.currency} className="block whitespace-nowrap">
          {formatAmount(amount)}
        </span>
      ))}
    </>
  );
}

type RowViewProperties = {
  row: RegisterRow;
  accountName: string;
  names: AccountNames;
  onOpen: () => void;
  ticked: boolean;
  /** None for a key `me` doesn't let delete: no checkbox. Null while its entry is open to edit in another of its rows. */
  onTick?: ((checked: boolean) => void) | null;
};

/** A line of the register: a click anywhere but on its checkbox opens its entry. */
export function RowView({ row, accountName, names, onOpen, ticked, onTick }: RowViewProperties) {
  const date = formatShortDate(row.date);
  const cell = amountCell(row.amount);
  return (
    <tr onClick={onOpen} className="cursor-pointer border-t border-[var(--color-table-divider)] hover:bg-[var(--color-table-row-hover)]">
      {onTick !== undefined ? (
        // A click beside the checkbox doesn't open the row.
        <td className="px-3 py-1.5 align-top" onClick={(event) => event.stopPropagation()}>
          <Checkbox aria-label={`Select ${entryRowName(row)}`} checked={ticked} disabled={onTick === null} onChange={(event) => onTick?.(event.target.checked)} />
        </td>
      ) : null}
      <td className={`${CELL} whitespace-nowrap`}>
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onOpen();
          }}
          aria-label={`${date}: open this transaction`}
          className="text-[var(--color-link-text)] hover:underline"
        >
          {date}
        </button>
        {row.flag === "!" ? (
          <Badge variant="warning" size="sm" className="ml-2">
            Needs review
          </Badge>
        ) : null}
      </td>
      {/* Ref No. over Type, Payee over Account, as QuickBooks; the top one keeps its line when it's blank. */}
      <td className={`${CELL} text-[var(--color-text-primary)]`}>
        <span className="block min-h-[21px] truncate text-[var(--color-text-global)]" title={entryReference(row.entryMetadata)}>
          {entryReference(row.entryMetadata)}
        </span>
        <span className="block truncate">{shownEntryType(row.entryMetadata)}</span>
      </td>
      <td className={`${CELL} text-[var(--color-text-primary)]`}>
        <span className="block min-h-[21px] truncate text-[var(--color-text-global)]">{row.payee}</span>
        <span className="block truncate" title={row.otherAccounts.map((other) => accountTitle(other, names)).join(", ")}>
          {otherAccountCell(row.otherAccounts, names)}
        </span>
      </td>
      <td className={`${CELL} text-[var(--color-text-primary)]`}>
        {row.narration}
        {row.bankChange ? <BankChangeBadge change={row.bankChange} className="ml-2 inline-flex align-middle" /> : null}
      </td>
      <td className={`${CELL} text-right tabular-nums text-[var(--color-text-global)]`}>{cell.column === 0 ? formatAmount(cell.shown) : ""}</td>
      <td className={`${CELL} text-right tabular-nums text-[var(--color-text-global)]`}>{cell.column === 1 ? formatAmount(cell.shown) : ""}</td>
      <td className={`${CELL} text-right tabular-nums text-[var(--color-text-global)]`}>
        <BalanceLines amounts={shownBalance(accountName, row.balance)} />
        {row.exact ? null : <span className="text-xs text-[var(--color-icon-secondary)]">(rounded)</span>}
      </td>
    </tr>
  );
}
