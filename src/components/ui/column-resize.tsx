"use client";

import { useRef, useSyncExternalStore, type CSSProperties } from "react";

/**
 * Columns resized with the mouse (the maintainer, 2026-12-03): a handle on
 * the line at a heading's right edge (`COLUMN_LINES`) to drag, double-clicked to put the column back,
 * and the arrow keys once it's focused. Until a column is resized the table
 * lays itself out as before; from then on every column has its width in
 * pixels, except one that takes whatever is left (`filler`): a widened
 * column takes its room first (down to 160px), then the table grows and
 * scrolls sideways; a narrowed one gives the room back to it.
 * The widths are kept for the tab's session (sessionStorage), per table
 * name; tables of one name (a drill-down's, one per account) share them.
 */

/** The columns' widths in pixels, and the widths they had before any was resized (a double-click puts one back). */
type ColumnWidths = { before: number[]; widths: number[] };

const STORAGE_KEY = "newgl:column-widths";
const NARROWEST = 48;
const KEY_STEP = 16;
// The column that takes what's left gives up its spare room to a widened column down to this, before the table grows.
const FILLER_FLOOR = 160;

// Every table's widths, read from storage once; each change makes a new record, so a table's widths stay the same object until they change.
let tables: Record<string, ColumnWidths> | null = null;
const listeners = new Set<() => void>();

function storedTables(): Record<string, ColumnWidths> {
  if (tables === null) {
    try {
      tables = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, ColumnWidths>;
    } catch {
      tables = {};
    }
  }
  return tables;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function store(table: string, widths: ColumnWidths | null): void {
  const next = { ...storedTables() };
  if (widths) next[table] = widths;
  else delete next[table];
  tables = next;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Without storage the widths last as long as the page.
  }
  listeners.forEach((listener) => listener());
}

/** The widths the columns have on screen, from the first heading row (a heading over several columns is shared evenly); null when they don't add up to `count`. */
function measured(table: HTMLTableElement, count: number): number[] | null {
  const widths: number[] = [];
  for (const cell of Array.from(table.tHead?.rows[0]?.cells ?? [])) {
    const width = cell.getBoundingClientRect().width / cell.colSpan;
    for (let part = 0; part < cell.colSpan; part += 1) widths.push(Math.round(width));
  }
  return widths.length === count ? widths : null;
}

// Widths with their unit: while dragging they're set on the page directly, which, unlike React, ignores a bare number.
function tableStyleOf(sizes: ColumnWidths): CSSProperties {
  return { tableLayout: "fixed", minWidth: `${sizes.widths.reduce((total, width) => total + width, 0)}px` };
}

function columnStyleOf(sizes: ColumnWidths, filler: number, index: number): CSSProperties {
  return { width: index === filler ? "auto" : `${sizes.widths[index]}px` };
}

/**
 * A thin grey line between the columns, down the headings and every row
 * (the maintainer's example, 2026-12-03): give it to a resizable table's
 * class. A cell spanning the whole row (a detail form) has none.
 */
export const COLUMN_LINES =
  "[&>thead>tr>th+th]:border-l [&>thead>tr>th+th]:border-l-[color:var(--color-table-divider)] [&>tbody>tr>td+td]:border-l [&>tbody>tr>td+td]:border-l-[color:var(--color-table-divider)]";

// The handle sits on the line at the heading's right edge; under the mouse, while dragging or focused, the line is a darker grey.
const HANDLE_CLASSES =
  "absolute right-0 top-0 z-10 flex h-full w-2 cursor-col-resize touch-none select-none justify-end outline-none after:w-0.5 hover:after:bg-[var(--color-icon-secondary)] focus-visible:after:bg-[var(--color-icon-secondary)] active:after:bg-[var(--color-icon-secondary)]";

/**
 * A table's resizable columns: `table` names it for the session's widths,
 * `count` is how many columns it has (a stored width for another count is
 * dropped, as when a report compares another period) and `filler` the one
 * that takes what's left. Give the table `tableStyle`, each `<col>`
 * `columnStyle(index, its own style)`, and put `handle(index, heading)` in
 * each heading that resizes; that heading needs `relative`.
 */
export function useColumnResize(table: string, count: number, filler: number) {
  const saved = useSyncExternalStore(
    subscribe,
    () => storedTables()[table] ?? null,
    () => null
  );
  const current = saved && saved.widths.length === count && saved.before.length === count ? saved : null;
  const drag = useRef<{ index: number; table: HTMLTableElement; startX: number; base: ColumnWidths; latest: ColumnWidths } | null>(null);

  function commit(next: ColumnWidths | null): void {
    store(table, next);
  }

  // The widths on screen as a resize starts (the filler's is whatever it has now), with the widths before any resize.
  function starting(table: HTMLTableElement | null): ColumnWidths | null {
    const widths = table ? measured(table, count) : null;
    if (!widths) return current;
    return { before: current?.before ?? widths, widths };
  }

  // One column at `width`; the filler gives up or takes back the difference, never under its floor (or under what it had, if less).
  function resized(base: ColumnWidths, index: number, width: number): ColumnWidths {
    const wanted = Math.max(NARROWEST, Math.round(width));
    const fillerWidth = base.widths[filler];
    const nextFiller = index === filler ? wanted : Math.max(Math.min(fillerWidth, FILLER_FLOOR), fillerWidth - (wanted - base.widths[index]));
    return { before: base.before, widths: base.widths.map((each, at) => (at === index ? wanted : at === filler ? nextFiller : each)) };
  }

  // While dragging, the widths go straight to the page: the screen isn't rendered again on every move.
  function show(element: HTMLTableElement, sizes: ColumnWidths): void {
    Object.assign(element.style, tableStyleOf(sizes));
    element.querySelectorAll<HTMLElement>(":scope > colgroup > col").forEach((column, index) => Object.assign(column.style, columnStyleOf(sizes, filler, index)));
  }

  function finish(): void {
    const active = drag.current;
    drag.current = null;
    if (active && active.latest !== active.base) commit(active.latest);
  }

  function handle(index: number, heading: string) {
    return (
      <span
        role="separator"
        aria-orientation="vertical"
        aria-label={`Resize ${heading}`}
        aria-valuenow={current?.widths[index]}
        tabIndex={0}
        className={HANDLE_CLASSES}
        onPointerDown={(event) => {
          const table = event.currentTarget.closest("table");
          const base = starting(table);
          if (!table || !base || event.button !== 0) return;
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { index, table, startX: event.clientX, base, latest: base };
        }}
        onPointerMove={(event) => {
          const active = drag.current;
          if (!active || active.index !== index) return;
          active.latest = resized(active.base, index, active.base.widths[index] + event.clientX - active.startX);
          show(active.table, active.latest);
        }}
        onPointerUp={finish}
        onPointerCancel={finish}
        onDoubleClick={(event) => {
          const base = current ? starting(event.currentTarget.closest("table")) : null;
          if (!base) return;
          const next = resized(base, index, base.before[index]);
          // Every column back as it was: the table lays itself out again.
          commit(next.widths.every((width, at) => at === filler || width === next.before[at]) ? null : next);
        }}
        onKeyDown={(event) => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          const base = starting(event.currentTarget.closest("table"));
          if (base) commit(resized(base, index, base.widths[index] + (event.key === "ArrowRight" ? KEY_STEP : -KEY_STEP)));
        }}
      />
    );
  }

  return {
    tableStyle: current ? tableStyleOf(current) : undefined,
    columnStyle: (index: number, own?: CSSProperties): CSSProperties | undefined => (current ? columnStyleOf(current, filler, index) : own),
    handle
  };
}
