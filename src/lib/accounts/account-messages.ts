/**
 * The account changes' words, apart from the account types and the save
 * flow, so a page that only shows them (Bank Transactions' toast) doesn't
 * load the rest (the performance skill: little JavaScript).
 */

/** The toast after the account panel saves: the new account by the name it shows. */
export function savedMessage(shown: string, created: boolean): string {
  return created ? `${shown} created` : "Changes saved";
}
