import { formatAmount } from "@/lib/money/format-amount";
import { formatLongDate, type IsoDate } from "@/lib/reports/dates";

/** The cash at the end of a day, in the currency shown. */
export type CashPoint = { date: IsoDate; number: string };

const MONTH = new Intl.DateTimeFormat("en-US", { month: "short" });
const SCALE = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

function monthName(date: IsoDate): string {
  const [year, month] = date.split("-").map(Number);
  return MONTH.format(new Date(year, month - 1, 1));
}

/** Round steps of the scale that hold every value and zero: at most five lines. */
function scaleLines(values: readonly number[]): number[] {
  const lowest = Math.min(0, ...values);
  const highest = Math.max(0, ...values);
  const rough = (highest - lowest || 1) / 3;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = magnitude * ([1, 2, 2.5, 5].find((multiple) => multiple * magnitude >= rough) ?? 10);
  const first = Math.floor(lowest / step);
  const last = Math.ceil(highest / step);
  return Array.from({ length: last - first + 1 }, (unused, index) => (first + index) * step);
}

/**
 * The chart: pixels only, so its heights may be JavaScript numbers. Each
 * month is a stop that shows its exact figure on hover or focus, and says
 * it to a screen reader.
 */
export function CashChart({ points, currency }: { points: readonly CashPoint[]; currency: string }) {
  const values = points.map((point) => Number(point.number));
  const lines = scaleLines(values);
  const [bottom, top] = [lines[0], lines[lines.length - 1]];
  const height = (value: number) => ((top - value) / (top - bottom)) * 100;
  // Each point sits in the middle of its month's column.
  const across = (index: number) => ((index + 0.5) / points.length) * 100;
  const path = values.map((value, index) => `${index === 0 ? "M" : "L"}${across(index)} ${height(value)}`).join(" ");
  const area = `${path} L${across(values.length - 1)} ${height(0)} L${across(0)} ${height(0)} Z`;
  return (
    <div className="flex min-h-0 flex-1 gap-2 pt-8 text-xs text-[var(--color-icon-secondary)]">
      <div aria-hidden="true" className="relative mb-6 w-10 shrink-0 tabular-nums">
        {lines.map((line) => (
          <span key={line} className="absolute right-0 -translate-y-1/2" style={{ top: `${height(line)}%` }}>
            {SCALE.format(line)}
          </span>
        ))}
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="relative min-h-0 flex-1">
          {lines.map((line) => (
            <span key={line} aria-hidden="true" className={`absolute inset-x-0 border-t ${line === 0 ? "border-[var(--color-icon-secondary)]" : "border-[var(--color-divider-tertiary)]"}`} style={{ top: `${height(line)}%` }} />
          ))}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 h-full w-full overflow-visible text-[var(--color-ui-primary)]">
            <path d={area} fill="currentColor" opacity="0.12" />
            <path d={path} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
          <ul aria-label="Cash balance by month" className="absolute inset-0 flex">
            {points.map((point, index) => (
              <li key={point.date} tabIndex={0} className="group relative h-full flex-1 outline-none">
                <span aria-hidden="true" className="absolute inset-y-0 left-1/2 hidden border-l border-[var(--color-icon-secondary)] group-hover:block group-focus:block" />
                <span
                  aria-hidden="true"
                  className={`absolute left-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--color-container-background-primary)] bg-[var(--color-ui-primary)] group-hover:opacity-100 group-focus:opacity-100 ${index === points.length - 1 ? "" : "opacity-0"}`}
                  style={{ top: `${height(values[index])}%` }}
                />
                {/* Always in the page, for a screen reader; seen on hover and focus. Near an edge it grows inwards. */}
                <span
                  className={`pointer-events-none absolute bottom-full z-10 mb-1 whitespace-nowrap rounded border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] px-2 py-1 text-[var(--color-text-primary)] opacity-0 shadow-md group-hover:opacity-100 group-focus:opacity-100 ${
                    index < points.length / 3 ? "left-0" : index >= (points.length * 2) / 3 ? "right-0" : "left-1/2 -translate-x-1/2"
                  }`}
                >
                  {`${formatLongDate(point.date)}: `}
                  <strong className="font-semibold tabular-nums text-[var(--color-text-global)]">{formatAmount({ number: point.number, currency })}</strong>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div aria-hidden="true" className="flex h-6 items-end">
          {points.map((point, index) => (
            // A narrow card names every third month, today's included.
            <span key={point.date} className={`flex min-w-0 flex-1 justify-center whitespace-nowrap ${(points.length - 1 - index) % 3 === 0 ? "" : "invisible sm:visible"}`}>
              {monthName(point.date)}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
