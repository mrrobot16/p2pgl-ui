"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { MAXIMUM_PRINTED_COLUMNS } from "@/lib/reports/printed-columns";

type WideTableFrameProperties = {
  /** How many value columns the table has. */
  columnCount: number;
  /** The last column is *Total*, held in place on the right. */
  totalLast: boolean;
  children: ReactNode;
};

/**
 * Around a report's table of several columns (docs/parity/reports.md, Wide
 * reports): when it's wider than the card it scrolls sideways, with the
 * arrow keys too, under a shadow on each side that has hidden columns. The
 * look, what stays in place and printing are in src/styles/reports.css.
 */
export function WideTableFrame({ columnCount, totalLast, children }: WideTableFrameProperties) {
  const frameReference = useRef<HTMLDivElement>(null);
  const scrollerReference = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let left = false;
    let stop = () => {};
    // Loaded with the first report of several columns: the pages stay within their first-load budget.
    void import("@/lib/reports/measure-wide-table").then(({ measureWideTable }) => {
      if (!left && frameReference.current && scrollerReference.current) stop = measureWideTable(frameReference.current, scrollerReference.current, totalLast);
    });
    return () => {
      left = true;
      stop();
    };
  }, [columnCount, totalLast]);

  const tooManyToPrint = columnCount > MAXIMUM_PRINTED_COLUMNS;
  return (
    <>
      <div ref={frameReference} className={`report-wide-frame ${tooManyToPrint ? "no-print" : ""}`}>
        <div ref={scrollerReference} role="group" aria-label="Report columns" className="report-wide-scroller">
          {children}
        </div>
      </div>
      {tooManyToPrint ? (
        <p className="hidden text-center print:block">
          {`${columnCount} columns are too many to print on a page. Show ${MAXIMUM_PRINTED_COLUMNS} or fewer, then print again.`}
        </p>
      ) : null}
    </>
  );
}
