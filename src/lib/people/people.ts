import type { AccessListQuery, AccessRole } from "@/graphql/generated/ledger/people";

export type Person = AccessListQuery["accessList"][number];

/** The roles as the screen names them (the maintainer, 2026-11-29), with gl-node's own descriptions. */
export const ROLES: readonly { value: AccessRole; label: string; description: string }[] = [
  { value: "READ", label: "Read only", description: "Reports, balances, the journal: nothing that changes anything." },
  { value: "WRITE", label: "Standard", description: "Also enters transactions and manages accounts." },
  { value: "ADMIN", label: "Admin", description: "Everything, including people and keys." }
];

export function roleLabel(role: AccessRole): string {
  return ROLES.find((each) => each.value === role)?.label ?? role;
}

/** *Active*, or *Expired* past the key's last day (gl-node refuses it until a new grant). */
export function statusText(person: Pick<Person, "expired">): string {
  return person.expired ? "Expired" : "Active";
}

/** The people by name, any case; those whose name holds `search`. */
export function shownPeople(people: readonly Person[], search: string): Person[] {
  const wanted = search.trim().toLowerCase();
  return people.filter((person) => wanted === "" || person.name.toLowerCase().includes(wanted)).sort((first, second) => first.name.localeCompare(second.name, undefined, { sensitivity: "base" }));
}
