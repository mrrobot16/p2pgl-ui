/**
 * An account's Beancount name, made once from what's typed and never
 * changed (the maintainer, 2026-11-30): accents dropped, every run of other
 * characters a hyphen, the first letter a capital. *Office Supplies* under
 * Expenses is `Expenses:Office-Supplies`.
 */
export function nameSegment(typed: string): string {
  const segment = typed
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return segment.charAt(0).toUpperCase() + segment.slice(1);
}

/** The full name: the parent's (or the root) and the segment. */
export function fullAccountName(parent: string, typed: string): string {
  const segment = nameSegment(typed);
  return segment === "" ? "" : `${parent}:${segment}`;
}

/**
 * What's wrong with a new account's name, or null. `taken` holds every
 * account's name, closed ones too; a name differing only in case counts
 * as taken (Beancount would keep both, and nobody could tell them apart).
 */
export function accountNameProblem(typed: string, fullName: string, taken: ReadonlySet<string>): string | null {
  if (typed.trim() === "") return "Enter the account's name.";
  if (fullName === "") return "Use letters or digits in the name.";
  const existing = [...taken].find((name) => name.toLowerCase() === fullName.toLowerCase());
  if (existing) return `There's already an account in the books as ${existing}.`;
  return null;
}

/** A currency or commodity Beancount takes: a capital, then capitals, digits and `'._-`, 2 to 24 in all, ending in a capital or digit. */
export function isCurrencyCode(code: string): boolean {
  return /^[A-Z][A-Z0-9'._-]{0,22}[A-Z0-9]$/.test(code);
}

/** The currency most of the accounts take, for a new one; USD for books with none. */
export function mostUsedCurrency(accounts: readonly { currencies: readonly string[]; closedOn?: string | null }[]): string {
  const counts = new Map<string, number>();
  for (const account of accounts) {
    if (account.closedOn) continue;
    for (const currency of account.currencies) counts.set(currency, (counts.get(currency) ?? 0) + 1);
  }
  let best = "USD";
  let bestCount = 0;
  for (const [currency, count] of counts) {
    if (count > bestCount || (count === bestCount && currency < best)) {
      best = currency;
      bestCount = count;
    }
  }
  return best;
}
