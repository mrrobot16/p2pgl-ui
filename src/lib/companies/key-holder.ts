import type { MeQuery } from "@/graphql/generated/ledger/me";

/**
 * Who a company's key is, as gl-node's `me` said (docs/parity/me.md): kept
 * with the company in this tab, asked at sign-in and again after switching.
 */
export type KeyHolder = {
  role: "READ" | "WRITE" | "ADMIN" | "OPERATOR";
  /** None for the operator key. */
  userId: string | null;
  /** None for the operator key. */
  name: string | null;
  /** The last day the key works, in UTC (`YYYY-MM-DD`); none when it doesn't expire. */
  expires: string | null;
  /** Every root query and mutation the key may run on this node. */
  allowedFields: string[];
  /** The company's display label; none until one is set. */
  label: string | null;
  /** `MM-DD`; none until an admin sets one. */
  fiscalYearStart: string | null;
};

export function keyHolderFrom(me: MeQuery["me"]): KeyHolder {
  return {
    role: me.role,
    userId: me.userId ?? null,
    name: me.name ?? null,
    expires: me.expires ?? null,
    allowedFields: [...me.allowedFields],
    label: me.label ?? null,
    fiscalYearStart: me.fiscalYearStart ?? null
  };
}

const ROLES: ReadonlySet<string> = new Set(["READ", "WRITE", "ADMIN", "OPERATOR"]);

function isTextOrNull(value: unknown): boolean {
  return value === null || typeof value === "string";
}

/** Whether a value read back from storage is a key holder. */
export function isKeyHolder(value: unknown): value is KeyHolder {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.role === "string" &&
    ROLES.has(candidate.role) &&
    ["userId", "name", "expires", "label", "fiscalYearStart"].every((field) => isTextOrNull(candidate[field])) &&
    Array.isArray(candidate.allowedFields) &&
    candidate.allowedFields.every((field) => typeof field === "string")
  );
}

/** The name the account menu shows: the person's, or *Operator* for the node's own key. */
export function holderName(holder: KeyHolder): string {
  if (holder.role === "OPERATOR") return "Operator";
  return holder.name?.trim() || "Unnamed";
}

/** The avatar's letters: the first of the name's first two words (*Olive Operator* → *OO*). */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter((word) => word !== "");
  const letters = words.slice(0, 2).map((word) => Array.from(word)[0] ?? "");
  return letters.join("").toUpperCase() || "?";
}

const ROLE_NAMES: Record<KeyHolder["role"], string> = { READ: "Read only", WRITE: "Standard", ADMIN: "Admin", OPERATOR: "Operator" };

/** Manage users' role names, and *Operator*. */
export function holderRoleName(role: KeyHolder["role"]): string {
  return ROLE_NAMES[role];
}

const EXPIRY_FORMAT = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** *Key works until Dec 31, 2026*: the last day, as gl-node says it (UTC); none without an expiry. */
export function expiryLine(expires: string | null): string | null {
  if (!expires) return null;
  const day = new Date(`${expires}T00:00:00Z`);
  if (Number.isNaN(day.getTime())) return null;
  return `Key works until ${EXPIRY_FORMAT.format(day)}`;
}

/** Whether the key may run a root field here. */
export function allows(holder: KeyHolder | null, field: string): boolean {
  return holder?.allowedFields.includes(field) ?? false;
}
