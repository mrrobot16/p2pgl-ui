/** With less room than this, *Total* isn't held in place: it and *Account* would leave none for the rest. */
const NARROWEST_FOR_TOTAL = 640;

/** A landscape Letter page between its half-inch margins, in CSS pixels, less a little for rounding (A4 is wider). */
const LANDSCAPE_WIDTH = 950;

/**
 * Keeps what src/styles/reports.css needs about a wide report's table on
 * its frame, as it scrolls and changes size: which sides have hidden
 * columns, whether *Total* (`totalLast`: it's the last column) is held in
 * place, the held columns' widths, and how much the print shrinks. They go
 * straight to the page, so scrolling renders nothing again. Returns what
 * stops it.
 */
export function measureWideTable(frame: HTMLElement, scroller: HTMLElement, totalLast: boolean): () => void {
  const table = scroller.querySelector("table");
  const headings = table?.tHead?.rows[0]?.cells;
  if (!table || !headings) return () => {};
  const accountHeading = headings[0];
  const lastHeading = headings[headings.length - 1];

  const measure = () => {
    const hidden = scroller.scrollWidth - scroller.clientWidth;
    const holdsTotal = totalLast && scroller.clientWidth >= NARROWEST_FOR_TOTAL;
    frame.toggleAttribute("data-holds-total", holdsTotal);
    // A pixel of slack: a zoomed page scrolls by fractions.
    frame.toggleAttribute("data-more-before", scroller.scrollLeft > 1);
    frame.toggleAttribute("data-more-after", scroller.scrollLeft < hidden - 1);
    frame.style.setProperty("--account-width", `${accountHeading.offsetWidth}px`);
    frame.style.setProperty("--total-width", holdsTotal ? `${lastHeading.offsetWidth}px` : "0px");
    frame.style.setProperty("--print-zoom", String(Math.min(1, LANDSCAPE_WIDTH / table.offsetWidth)));
    // Focusable only while there's something to scroll, for the arrow keys.
    if (hidden > 1) scroller.tabIndex = 0;
    else scroller.removeAttribute("tabindex");
  };

  const observer = new ResizeObserver(() => {
    // The print's own layout isn't measured: it would change the zoom it's printed at.
    if (!window.matchMedia("print").matches) measure();
  });
  for (const element of [scroller, table, accountHeading, lastHeading]) observer.observe(element);
  scroller.addEventListener("scroll", measure, { passive: true });
  return () => {
    observer.disconnect();
    scroller.removeEventListener("scroll", measure);
  };
}
