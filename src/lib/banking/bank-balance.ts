import { negateAmounts, type Amount } from "@/lib/money/amounts";
import { formatShortDate, isoDateOf } from "@/lib/reports/dates";

/**
 * A bank's name and the balance it gives, apart from the rest of what Bank
 * Transactions does with banks (`banks.ts`): the chart of accounts shows
 * these only.
 */

/** What the screen calls a bank Plaid didn't name. */
const UNNAMED_BANK = "Your bank";

export function bankName(bank: { institutionName: string | null }): string {
  return bank.institutionName?.trim() || UNNAMED_BANK;
}

/** Whether a ledger account is a liability: its balances are shown turned, what's owed positive. */
function isLiability(ledgerAccount: string): boolean {
  return /^Liabilities(:|$)/.test(ledgerAccount);
}

/**
 * The bank's balance (gl-node's `currentBalance`, in the ledger's sign) as
 * the card shows it beside *Posted*: a card's or a loan's what's owed,
 * positive.
 */
export function bankBalanceShown(currentBalance: Amount | null, ledgerAccount: string): Amount | null {
  if (currentBalance === null) return null;
  return isLiability(ledgerAccount) ? negateAmounts([currentBalance])[0] : currentBalance;
}

const READ_TIME = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" });

/**
 * When the card's bank balance was read, for its hover: `As of 12/01/2026,
 * 3:04 PM, from First Platypus Bank`, in the browser's time; null without
 * a time gl-node can read.
 */
export function balanceReadText(balanceReadAt: string | null, bankName: string): string | null {
  if (balanceReadAt === null) return null;
  const moment = new Date(balanceReadAt);
  if (Number.isNaN(moment.getTime())) return null;
  // Some browsers put a narrow no-break space before AM/PM: written as a plain one, as approved.
  return `As of ${formatShortDate(isoDateOf(moment))}, ${READ_TIME.format(moment).replace(/\u202f/g, " ")}, from ${bankName}`;
}
