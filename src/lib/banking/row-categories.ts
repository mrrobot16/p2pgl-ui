import { NO_NAMES, searchWords, shownPathUnderRoot } from "@/lib/accounts/account-display";
import { accountType } from "@/lib/accounts/account-types";
import type { InboxCategory } from "@/lib/banking/inbox-categories";
import { formatShortDate, type IsoDate } from "@/lib/reports/dates";

/**
 * A category as one row's list shows it (docs/parity/bank-transactions.md): its type on the right, as
 * the chart's *Account type* column, or its root when none is recorded; greyed, with when it opens as
 * its tooltip, when it opens after the row and the key may not open it earlier. With the inbox's code,
 * not the page's: naming a type takes the list of types.
 */
export type RowCategory = { value: string; label: string; rightLabel: string; disabled: boolean; hint?: string; /** The Beancount name, which the search matches too. */ keywords: string[] };

/** The categories for a row of `date`. One that opens after it can be chosen when the key may open it earlier (`openAccountEarlier`), which asks first. */
export function rowCategories(categories: readonly InboxCategory[], date: IsoDate, canOpenEarlier = false): RowCategory[] {
  return categories.map((category) => {
    const greyed = category.openedOn > date && !canOpenEarlier;
    return {
      value: category.value,
      label: category.label,
      rightLabel: accountType(category.typeKey)?.label ?? category.rightLabel,
      keywords: searchWords(category.value),
      disabled: greyed,
      ...(greyed ? { hint: `Opens ${formatShortDate(category.openedOn)}` } : {})
    };
  });
}

/** A list with the account chosen in it: one just added is chosen before the screen's list of accounts has it. */
export function optionsWithChosen(listed: RowCategory[], chosen: string): RowCategory[] {
  if (chosen === "" || listed.some((option) => option.value === chosen)) return listed;
  return [...listed, { value: chosen, label: shownPathUnderRoot(NO_NAMES, chosen), rightLabel: chosen.split(":")[0], disabled: false, keywords: searchWords(chosen) }];
}
