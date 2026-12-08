import { ACCOUNT_METADATA_KEYS } from "@/lib/accounts/metadata-keys";
import type { AccountTypeKey } from "@/lib/accounts/account-types";
import { statementSection, type ReportLine, type ReportSection } from "@/lib/reports/account-tree";

/** Each account's `ui-type`, by account name; accounts without one aren't in it. */
export type AccountTypes = ReadonlyMap<string, string>;

/** The types in gl-node's `accounts`. */
export function accountTypes(accounts: readonly { name: string; metadata: readonly { key: string; value: string }[] }[]): AccountTypes {
  return new Map(
    accounts.flatMap((account) => {
      const type = account.metadata.find((entry) => entry.key === ACCOUNT_METADATA_KEYS.type)?.value;
      return type ? [[account.name, type] as const] : [];
    })
  );
}

/**
 * The type an account goes by (docs/parity/report-sections.md): its own,
 * or its nearest parent's. One that isn't among `fitting`, the types of
 * the account's root, counts as none. Null with no such type.
 */
export function typeOfAccount<Type extends AccountTypeKey>(account: string, types: AccountTypes, fitting: readonly Type[]): Type | null {
  const own = fitting.find((type) => type === types.get(account));
  if (own) return own;
  const parentEnd = account.lastIndexOf(":");
  return parentEnd === -1 ? null : typeOfAccount(account.slice(0, parentEnd), types, fitting);
}

/** A statement's group: one type's accounts, or a heading over groups. */
export type GroupLayout = { label: string } & ({ type: AccountTypeKey } | { key: string; groups: readonly GroupLayout[] });

/** A group with figures: the groups inside it, or its accounts, and their total in stored signs. */
export type AccountGroup = { key: string; label: string; groups: AccountGroup[]; nodes: ReportSection["nodes"]; total: ReportSection["total"] };

/** A section whose `nodes` are only the accounts in none of its groups; its total counts every account. */
export type GroupedSection = ReportSection & { groups: AccountGroup[] };

function layoutTypes(layout: readonly GroupLayout[]): AccountTypeKey[] {
  return layout.flatMap((group) => ("type" in group ? [group.type] : layoutTypes(group.groups)));
}

/**
 * A statement's section with its accounts in their types' groups. A group
 * with no figures in any column is left out. An account and the accounts
 * under it can be in different groups, each with the parent's heading.
 */
export function groupedSection(root: string, lines: readonly ReportLine[], columnCount: number, layout: readonly GroupLayout[], types: AccountTypes): GroupedSection {
  const fitting = layoutTypes(layout);
  const linesByType = new Map<AccountTypeKey | null, ReportLine[]>();
  for (const line of lines) {
    const type = typeOfAccount(line.account, types, fitting);
    const typeLines = linesByType.get(type);
    if (typeLines) typeLines.push(line);
    else linesByType.set(type, [line]);
  }
  const linesOf = (groupTypes: readonly AccountTypeKey[]) => groupTypes.flatMap((type) => linesByType.get(type) ?? []);
  const build = (groups: readonly GroupLayout[]): AccountGroup[] =>
    groups.flatMap((group): AccountGroup[] => {
      const section = statementSection(group.label, linesOf(layoutTypes([group])), columnCount);
      if (section.nodes.length === 0) return [];
      if ("type" in group) return [{ key: group.type, label: group.label, groups: [], nodes: section.nodes, total: section.total }];
      return [{ key: group.key, label: group.label, groups: build(group.groups), nodes: [], total: section.total }];
    });
  return { root, groups: build(layout), nodes: statementSection(root, linesByType.get(null) ?? [], columnCount).nodes, total: statementSection(root, lines, columnCount).total };
}
