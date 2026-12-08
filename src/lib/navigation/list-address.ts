/**
 * A list's filters in its address (docs/parity/app-shell.md, *coming back
 * to a page as it was left*): the search and the page, beside the dates and
 * the account each page already keeps there.
 */

/** The parts of a query joined, the empty ones left out. */
export function joinParameters(...parts: string[]): string {
  return parts.filter((part) => part !== "").join("&");
}

/** `page=3` for the third page; nothing for the first. */
export function pageParameter(pageIndex: number): string {
  return pageIndex > 0 ? `page=${pageIndex + 1}` : "";
}

/** The page the address names, counted from 0; the first for none or one that isn't a page number. */
export function readPageIndex(parameters: URLSearchParams): number {
  const page = Number(parameters.get("page"));
  return Number.isInteger(page) && page >= 1 ? page - 1 : 0;
}

/** `name=text` for a typed filter; nothing while it's empty. */
export function textParameter(name: string, text: string): string {
  return text === "" ? "" : `${name}=${encodeURIComponent(text)}`;
}

/** The address's value for `name` when it's one of `allowed`; else `fallback`. */
export function readChoice<Choice extends string>(parameters: URLSearchParams, name: string, allowed: readonly Choice[], fallback: Choice): Choice {
  const value = parameters.get(name);
  return allowed.find((choice) => choice === value) ?? fallback;
}

/** `name=value` unless it's the default. */
export function choiceParameter(name: string, value: string, fallback: string): string {
  return value === fallback ? "" : `${name}=${encodeURIComponent(value)}`;
}
