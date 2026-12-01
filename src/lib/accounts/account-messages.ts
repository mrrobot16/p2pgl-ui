/**
 * The account changes' words, apart from the account types and the save
 * flow, so a page that only shows them (Bank Transactions' toast) doesn't
 * load the rest (the performance skill: little JavaScript).
 */

/** An account's last part, as the chart and messages name it. */
export function shortName(fullName: string): string {
  return fullName.split(":").at(-1) ?? fullName;
}

/** The toast after the account panel saves. */
export function savedMessage(fullName: string, created: boolean): string {
  return created ? `${shortName(fullName)} created` : "Changes saved";
}
