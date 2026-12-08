"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { Figures, ToggleLabel, type DisplaySign } from "@/components/reports/report-figures";
import { WideTableFrame } from "@/components/reports/wide-table-frame";
import { COLUMN_LINES, useColumnResize } from "@/components/ui/column-resize";
import { figuresWithChange, nodesWithChange } from "@/lib/reports/change-columns";
import { negateAmounts, type Amounts } from "@/lib/money/amounts";
import { formatAmount } from "@/lib/money/format-amount";
import { parentKeys, reportRows, type AccountTreeNode, type ReportRow } from "@/lib/reports/account-tree";

/** A row inside a section after its accounts, such as the Balance Sheet's *Net Income*. `links`: where each column's figure leads. */
export type ExtraRow = { key: string; label: string; figures: readonly Amounts[]; links?: { name: string; addresses: readonly string[] } };

/** How a section or group's total reads: *Total for <label>* unless named, and `totalFromNode` when gl-node gave it (shown even when the answer isn't exact). */
type BlockTotal = { total: readonly Amounts[]; totalLabel?: string; totalFromNode?: boolean };

/** A collapsible section: any groups inside it (the Balance Sheet's *Current Assets*), its accounts, any extra rows, and its total. */
export type SectionBlock = BlockTotal & {
  kind: "section";
  key: string;
  label: string;
  groups?: readonly SectionBlock[];
  nodes: readonly AccountTreeNode[];
  extraRows?: readonly ExtraRow[];
  sign: DisplaySign;
  /** How the entries behind the figures are shown, when not as the figures: a cash flow is minus its account's change. */
  entrySign?: DisplaySign;
};

/** A collapsible heading over sections (the Balance Sheet's *Liabilities and Equity*), any rows before them, with its own total. */
export type GroupBlock = BlockTotal & { kind: "group"; key: string; label: string; leadingRows?: readonly ExtraRow[]; sections: readonly SectionBlock[]; sign: DisplaySign };

/**
 * A single strong row (*Gross Profit*, *Net Income*). `fromNode` marks a
 * figure gl-node gave; one the screen added up is left blank when the
 * answer isn't exact.
 */
export type LineBlock = { kind: "line"; key: string; label: string; figures: readonly Amounts[]; sign: DisplaySign; fromNode: boolean };

export type ReportBlock = SectionBlock | GroupBlock | LineBlock;

/** The key a section or group is collapsed under, apart from account names. */
export function blockKey(key: string): string {
  return `section:${key}`;
}

function sectionKeys(section: SectionBlock): string[] {
  return [blockKey(section.key), ...(section.groups ?? []).flatMap(sectionKeys), ...parentKeys(section.key, section.nodes)];
}

/** The collapse key of every section, group and parent account, for *Collapse all*. */
export function blockKeys(blocks: readonly ReportBlock[]): string[] {
  return blocks.flatMap((block) => {
    if (block.kind === "line") return [];
    return block.kind === "group" ? [blockKey(block.key), ...block.sections.flatMap(sectionKeys)] : sectionKeys(block);
  });
}

function withGroups(section: SectionBlock): SectionBlock[] {
  return [section, ...(section.groups ?? []).flatMap(withGroups)];
}

/** The section under `key`, wherever it sits, with the accounts of every group inside it; null when there's none. */
export function findSectionBlock(blocks: readonly ReportBlock[], key: string): SectionBlock | null {
  const sections = blocks.flatMap((block) => (block.kind === "line" ? [] : block.kind === "group" ? block.sections : [block])).flatMap(withGroups);
  const found = sections.find((section) => section.key === key);
  if (!found) return null;
  // The groups' accounts come before the section's own, as the table lists them.
  return { ...found, nodes: [...withGroups(found).slice(1), found].flatMap((section) => section.nodes) };
}

const ROW_CLASSES = "border-b border-[var(--color-container-background-secondary)]";
const CELL_CLASSES = "px-3 py-1 text-[var(--color-text-primary)]";
const AMOUNT_CLASSES = `${CELL_CLASSES} text-right tabular-nums`;
// Accounts start 1.5rem in and go 1.5rem further per level (the old app's).
const INDENT_BASE_REM = 1.5;
const INDENT_STEP_REM = 1.5;
// A group inside a section starts where the section's accounts do; a group inside it, and its accounts, 1rem further.
const GROUP_STEP_REM = 1;

function columnIndexes(columnCount: number): number[] {
  return Array.from({ length: columnCount }, (unused, index) => index);
}

function TotalRow({ label, figures, sign, columnCount, paddingLeft, strong = "font-semibold" }: { label: string; figures: readonly Amounts[]; sign: DisplaySign; columnCount: number; paddingLeft?: string; strong?: string }) {
  return (
    <tr className={ROW_CLASSES}>
      <td className={`${CELL_CLASSES} ${strong}`} style={paddingLeft ? { paddingLeft } : undefined}>
        {label}
      </td>
      {columnIndexes(columnCount).map((index) => (
        <td key={index} className={`${AMOUNT_CLASSES} ${strong}`}>
          <Figures amounts={figures[index]} sign={sign} total />
        </td>
      ))}
    </tr>
  );
}

type AccountRowProperties = {
  row: ReportRow;
  /** How many groups the account's section is inside, itself counted; 0 for a section. */
  level: number;
  columnLabels: readonly string[];
  sign: DisplaySign;
  showTotals: boolean;
  onToggle: (name: string) => void;
  /** Opens the drill-down behind a figure of the row's own, in that column; none, the figures aren't links. */
  onDrill?: (columnIndex: number) => void;
  /** The columns, from the first, that can be drilled into. */
  drillableColumns: number;
};

/** A cell's figures in one line, as a button's or link's name starts. */
function spokenFigures(amounts: Amounts, sign: DisplaySign): string {
  return (sign === -1 ? negateAmounts(amounts) : amounts).map((amount) => formatAmount(amount)).join(", ");
}

/** A figure that opens the entries behind it; its name starts with what it shows. */
function DrillButton({ amounts, sign, label, onDrill }: { amounts: Amounts; sign: DisplaySign; label: string; onDrill: () => void }) {
  return (
    <button type="button" onClick={onDrill} aria-label={`${spokenFigures(amounts, sign)}: entries for ${label}`} className="tabular-nums hover:text-[var(--color-link-text)] hover:underline">
      <Figures amounts={amounts} sign={sign} />
    </button>
  );
}

function AccountRow({ row, level, columnLabels, sign, showTotals, onToggle, onDrill, drillableColumns }: AccountRowProperties) {
  const columnCount = columnLabels.length;
  const { node } = row;
  const paddingLeft = `${INDENT_BASE_REM + level * GROUP_STEP_REM + node.depth * INDENT_STEP_REM}rem`;
  if (row.kind === "parentTotal") return <TotalRow label={`Total for ${node.label}`} figures={node.total} sign={sign} columnCount={columnCount} paddingLeft={paddingLeft} />;

  // Open, a parent shows its own figures (if gl-node sent any); collapsed, its total.
  const figuresOf = (index: number): Amounts | null => {
    if (row.kind === "parent" && row.collapsed) return showTotals ? node.total[index] : null;
    return node.own?.[index] ?? null;
  };
  return (
    <tr className={ROW_CLASSES}>
      <td className="py-1 pr-3 text-[var(--color-text-primary)]" style={{ paddingLeft }}>
        {row.kind === "parent" ? <ToggleLabel label={node.label} open={!row.collapsed} onToggle={() => onToggle(row.key)} strong={false} /> : node.label}
      </td>
      {columnIndexes(columnCount).map((index) => {
        const figures = figuresOf(index);
        const ownShown = !(row.kind === "parent" && row.collapsed) && figures !== null && figures.length > 0;
        return (
          <td key={index} className={AMOUNT_CLASSES}>
            {onDrill && ownShown && index < drillableColumns ? (
              <DrillButton amounts={figures} sign={sign} label={columnCount > 1 ? `${node.label}, ${columnLabels[index]}` : node.label} onDrill={() => onDrill(index)} />
            ) : (
              <Figures amounts={figures} sign={sign} />
            )}
          </td>
        );
      })}
    </tr>
  );
}

type BlockProperties = {
  columnLabels: readonly string[];
  showTotals: boolean;
  collapsedNames: ReadonlySet<string>;
  onToggle: (name: string) => void;
  onDrill?: (sectionKey: string, columnIndex: number) => void;
  drillableColumns: number;
};

/** A section's or group's extra rows; a figure with a link opens it. */
function ExtraRows({ rows, sign, columnLabels }: { rows: readonly ExtraRow[] | undefined; sign: DisplaySign; columnLabels: readonly string[] }) {
  return (rows ?? []).map(({ key, label, figures, links }) => (
    <tr key={key} className={ROW_CLASSES}>
      <td className="py-1 pr-3 text-[var(--color-text-primary)]" style={{ paddingLeft: `${INDENT_BASE_REM}rem` }}>
        {label}
      </td>
      {columnLabels.map((columnLabel, index) => {
        const address = links?.addresses[index];
        const shown = <Figures amounts={figures[index]} sign={sign} />;
        return (
          <td key={index} className={AMOUNT_CLASSES}>
            {address && figures[index]?.length ? (
              <Link href={address} aria-label={`${spokenFigures(figures[index], sign)}: ${columnLabels.length > 1 ? `${links?.name}, ${columnLabel}` : links?.name}`} className="hover:text-[var(--color-link-text)] hover:underline">
                {shown}
              </Link>
            ) : (
              shown
            )}
          </td>
        );
      })}
    </tr>
  ));
}

/** Where a section's heading and total start: the cell's own padding, or further in for a group and for the total of a section under a heading. */
function sectionPadding(level: number, nested: boolean): { heading?: string; total?: string } {
  if (level === 0) return { total: nested ? "1rem" : undefined };
  const padding = `${INDENT_BASE_REM + (level - 1) * GROUP_STEP_REM}rem`;
  return { heading: padding, total: padding };
}

/**
 * A section's heading (its total on it when collapsed, as QuickBooks), the
 * groups inside it, its rows, then *Total for <section>*. `level`: 0 for a
 * section, 1 for a group inside it, and so on.
 */
function SectionRows({ block, nested, level = 0, ...shared }: BlockProperties & { block: SectionBlock; nested: boolean; level?: number }) {
  const { columnLabels, showTotals, collapsedNames, onToggle, onDrill, drillableColumns } = shared;
  const columnCount = columnLabels.length;
  const open = !collapsedNames.has(blockKey(block.key));
  const totalShown = showTotals || block.totalFromNode;
  const padding = sectionPadding(level, nested);
  const background = level > 0 ? "" : nested ? "bg-[var(--color-container-background-secondary)]" : "bg-[var(--color-report-row-alt)]";
  return (
    <>
      <tr className={`${ROW_CLASSES} ${background}`}>
        <td className={CELL_CLASSES} style={padding.heading ? { paddingLeft: padding.heading } : undefined}>
          <ToggleLabel label={block.label} open={open} onToggle={() => onToggle(blockKey(block.key))} strong />
        </td>
        {columnIndexes(columnCount).map((index) => (
          <td key={index} className={`${AMOUNT_CLASSES} font-semibold`}>
            {!open && totalShown ? <Figures amounts={block.total[index]} sign={block.sign} total /> : null}
          </td>
        ))}
      </tr>
      {open ? block.groups?.map((group) => <SectionRows key={group.key} block={group} nested={nested} level={level + 1} {...shared} />) : null}
      {open
        ? reportRows(block.key, block.nodes, collapsedNames, showTotals).map((row) => (
            <AccountRow
              key={row.key}
              row={row}
              level={level}
              columnLabels={columnLabels}
              sign={block.sign}
              showTotals={showTotals}
              onToggle={onToggle}
              onDrill={onDrill ? (columnIndex) => onDrill(block.key, columnIndex) : undefined}
              drillableColumns={drillableColumns}
            />
          ))
        : null}
      {open ? <ExtraRows rows={block.extraRows} sign={block.sign} columnLabels={columnLabels} /> : null}
      {open && totalShown ? <TotalRow label={block.totalLabel ?? `Total for ${block.label}`} figures={block.total} sign={block.sign} columnCount={columnCount} paddingLeft={padding.total} /> : null}
    </>
  );
}

function GroupRows({ block, columnLabels, showTotals, collapsedNames, onToggle, onDrill, drillableColumns }: BlockProperties & { block: GroupBlock }) {
  const columnCount = columnLabels.length;
  const open = !collapsedNames.has(blockKey(block.key));
  const totalShown = showTotals || block.totalFromNode;
  return (
    <>
      <tr className={`${ROW_CLASSES} bg-[var(--color-report-row-alt)]`}>
        <td className={CELL_CLASSES}>
          <ToggleLabel label={block.label} open={open} onToggle={() => onToggle(blockKey(block.key))} strong />
        </td>
        {columnIndexes(columnCount).map((index) => (
          <td key={index} className={`${AMOUNT_CLASSES} font-semibold`}>
            {!open && totalShown ? <Figures amounts={block.total[index]} sign={block.sign} total /> : null}
          </td>
        ))}
      </tr>
      {open ? <ExtraRows rows={block.leadingRows} sign={block.sign} columnLabels={columnLabels} /> : null}
      {open
        ? block.sections.map((section) => (
            <SectionRows key={section.key} block={section} nested columnLabels={columnLabels} showTotals={showTotals} collapsedNames={collapsedNames} onToggle={onToggle} onDrill={onDrill} drillableColumns={drillableColumns} />
          ))
        : null}
      {open && totalShown ? <TotalRow label={block.totalLabel ?? `Total for ${block.label}`} figures={block.total} sign={block.sign} columnCount={columnCount} /> : null}
    </>
  );
}

function LineRow({ block, columnCount, showTotals }: { block: LineBlock; columnCount: number; showTotals: boolean }) {
  const shown = block.fromNode || showTotals;
  return (
    <tr className={`${ROW_CLASSES} border-t border-t-[var(--color-divider-tertiary)] bg-[var(--color-report-row-alt)]`}>
      <td className={`${CELL_CLASSES} font-semibold`}>{block.label}</td>
      {columnIndexes(columnCount).map((index) => (
        <td key={index} className={`${AMOUNT_CLASSES} font-semibold`}>
          {shown ? <Figures amounts={block.figures[index]} sign={block.sign} total /> : null}
        </td>
      ))}
    </tr>
  );
}

/**
 * A comparison's blocks with *Change ($)* and *Change (%)* after its two
 * columns, on every row and total (docs/parity/reports.md, Compare to);
 * empty when the answers aren't exact.
 */
export function blocksWithChange(blocks: readonly ReportBlock[], include: boolean): ReportBlock[] {
  const extraWithChange = (extra: ExtraRow): ExtraRow => ({ ...extra, figures: figuresWithChange(extra.figures, include) });
  const sectionWithChange = (block: SectionBlock): SectionBlock => ({
    ...block,
    groups: block.groups?.map(sectionWithChange),
    nodes: nodesWithChange(block.nodes, include),
    extraRows: block.extraRows?.map(extraWithChange),
    total: figuresWithChange(block.total, include)
  });
  return blocks.map((block) => {
    if (block.kind === "section") return sectionWithChange(block);
    if (block.kind === "group") return { ...block, leadingRows: block.leadingRows?.map(extraWithChange), sections: block.sections.map(sectionWithChange), total: figuresWithChange(block.total, include) };
    return { ...block, figures: figuresWithChange(block.figures, include) };
  });
}

type ReportTableProperties = {
  /** The value columns' headings (`Debit`, `Credit`; or `Total`). */
  columnLabels: readonly string[];
  blocks: readonly ReportBlock[];
  /** False when gl-node marked the answer inexact: no totals the table adds up itself. */
  showTotals: boolean;
  collapsedNames: ReadonlySet<string>;
  onToggle: (name: string) => void;
  /** Rows after the blocks: the report's own totals (the Trial Balance's *Total*). */
  closingRows?: ReactNode;
  /** Makes each account's own figures open the drill-down for its section and column. */
  onDrill?: (sectionKey: string, columnIndex: number) => void;
  /** How many columns, from the first, are gl-node's answers (drillable); the rest are the change columns. Default: all. */
  drillableColumns?: number;
  /** A statement of several columns (docs/parity/reports.md, Wide reports): *Account* stays in place while they scroll, and *Total* when it comes last. */
  wide?: { totalLast: boolean } | null;
};

/**
 * A report's table: the header row, then its blocks (collapsible sections
 * of accounts nested by their parts, groups of sections, single lines) and
 * the totals the statement shows (docs/parity/reports.md).
 */
export function ReportTable({ columnLabels, blocks, showTotals, collapsedNames, onToggle, closingRows, onDrill, drillableColumns = columnLabels.length, wide = null }: ReportTableProperties) {
  const columnCount = columnLabels.length;
  const shared = { columnLabels, showTotals, collapsedNames, onToggle, onDrill, drillableColumns };
  // Each heading's right edge resizes its column, per report (a report with other columns starts over); Account takes what's left.
  const columns = useColumnResize(`report:${usePathname()}`, columnCount + 1, 0);
  const table = (
    <table style={columns.tableStyle} className={`${COLUMN_LINES} w-full border-collapse text-sm`}>
      <colgroup>
        <col style={columns.columnStyle(0)} />
        {columnLabels.map((label, index) => (
          <col key={`${index}:${label}`} style={columns.columnStyle(index + 1)} />
        ))}
      </colgroup>
      <thead>
        <tr className="border-y border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-accent)]">
          <th className={`${CELL_CLASSES} relative overflow-hidden text-ellipsis whitespace-nowrap text-left font-medium`}>
            Account
            {columns.handle(0, "Account")}
          </th>
          {columnLabels.map((label, index) => (
            <th key={index} className={`${CELL_CLASSES} relative overflow-hidden text-ellipsis whitespace-nowrap text-right font-medium`}>
              {label}
              {columns.handle(index + 1, label)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {blocks.map((block) => {
          if (block.kind === "group") return <GroupRows key={block.key} block={block} {...shared} />;
          if (block.kind === "line") return <LineRow key={block.key} block={block} columnCount={columnCount} showTotals={showTotals} />;
          return <SectionRows key={block.key} block={block} nested={false} {...shared} />;
        })}
        {closingRows}
      </tbody>
    </table>
  );
  if (!wide) return <div className="overflow-x-auto">{table}</div>;
  return (
    <WideTableFrame columnCount={columnCount} totalLast={wide.totalLast}>
      {table}
    </WideTableFrame>
  );
}
