import { typeOfAccount, type AccountTypes } from "@/lib/accounts/account-type-lookup";
import type { AccountTypeKey } from "@/lib/accounts/account-types";
import { statementSection, type ReportLine, type ReportSection } from "@/lib/reports/account-tree";
import type { AccountNames } from "@/lib/accounts/account-display";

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
export function groupedSection(root: string, lines: readonly ReportLine[], columnCount: number, layout: readonly GroupLayout[], types: AccountTypes, names: AccountNames): GroupedSection {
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
      const section = statementSection(group.label, linesOf(layoutTypes([group])), columnCount, names);
      if (section.nodes.length === 0) return [];
      if ("type" in group) return [{ key: group.type, label: group.label, groups: [], nodes: section.nodes, total: section.total }];
      return [{ key: group.key, label: group.label, groups: build(group.groups), nodes: [], total: section.total }];
    });
  return { root, groups: build(layout), nodes: statementSection(root, linesByType.get(null) ?? [], columnCount, names).nodes, total: statementSection(root, lines, columnCount, names).total };
}
