import { ArrowDown, ArrowUp } from "lucide-react";
import type { ReactNode } from "react";

import { Card } from "@/components/ui/card";
import { RetryButton } from "@/components/ui/retry-button";
import { Skeleton } from "@/components/ui/skeleton";
import type { Change } from "@/lib/home/period-figures";

export const HOME_LINK = "text-sm font-medium text-[var(--color-link-action)] hover:underline";

type HomeCardProperties = {
  title: string;
  /** The small words at the title's right: the dates. */
  note?: string;
  /** What to say in place of the figures when they couldn't be read. */
  failure: { message: string; error: unknown; retry: () => void } | null;
  loading: boolean;
  /** A newer answer is on its way: the last one shows dimmed. */
  stale?: boolean;
  footer: ReactNode;
  /** The whole row, for the cash chart. */
  wide?: boolean;
  /** Room for the donut above its list, where a phone has none beside it. */
  tallOnPhone?: boolean;
  /** The figures; none while it only keeps a card's place. */
  children?: ReactNode;
};

/** A card of *Business at a glance*: one height whatever it holds, so nothing moves when its figures come. */
export function HomeCard({ title, note, failure, loading, stale = false, footer, wide = false, tallOnPhone = false, children }: HomeCardProperties) {
  return (
    <Card aria-label={title} aria-busy={failure === null && (loading || stale)} className={`flex min-w-0 flex-col sm:h-[26rem] ${tallOnPhone ? "h-[33rem]" : "h-[28rem]"} ${wide ? "basis-full" : "grow basis-[22.5rem]"}`}>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h3 className="whitespace-nowrap text-xs font-semibold uppercase tracking-wide text-[var(--color-icon-secondary)]">{title}</h3>
        {note ? <span className="text-right text-xs text-[var(--color-icon-secondary)]">{note}</span> : null}
      </div>
      <div className={`flex min-h-0 flex-1 flex-col transition-opacity motion-reduce:transition-none ${stale ? "opacity-60" : ""}`}>
        {failure ? (
          <div role="alert" className="flex flex-col items-start gap-3 text-sm text-[var(--color-negative)]">
            {failure.message}
            <RetryButton error={failure.error} onRetry={failure.retry} />
          </div>
        ) : loading ? (
          <div role="status" aria-label={`Loading ${title}`} className="flex flex-1 flex-col gap-3">
            <Skeleton className="h-4 w-24 rounded" />
            <Skeleton className="h-8 w-40 rounded" />
            <Skeleton className="h-4 w-32 rounded" />
            <Skeleton className="mb-4 mt-3 w-full flex-1 rounded" />
          </div>
        ) : (
          children
        )}
      </div>
      <div className="pt-3">{footer}</div>
    </Card>
  );
}

/** What a card says in place of figures. */
export function CardMessage({ children }: { children: ReactNode }) {
  return <p className="text-sm text-[var(--color-text-primary)]">{children}</p>;
}

/** Beside a figure gl-node rounded. */
export function Rounded({ exact }: { exact: boolean }) {
  return exact ? null : <span className="ml-1.5 text-xs font-normal text-[var(--color-icon-secondary)]">(rounded)</span>;
}

/** *Up 12% from last year*: green when the move is `good`, orange when not. */
export function ChangeLine({ change, words, goodWhen }: { change: Change | null; words: string; goodWhen: "up" | "down" }) {
  if (change === null) return <p className="text-sm text-[var(--color-icon-secondary)]">Nothing to compare</p>;
  if (change.direction === "none") return <p className="text-sm text-[var(--color-icon-secondary)]">{`No change ${words}`}</p>;
  const Icon = change.direction === "up" ? ArrowUp : ArrowDown;
  return (
    <p className="flex items-start gap-1 text-sm text-[var(--color-text-primary)]">
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${change.direction === goodWhen ? "text-[var(--color-positive)]" : "text-orange-600 dark:text-orange-400"}`} aria-hidden="true" />
      <span>
        <strong className="font-semibold text-[var(--color-text-global)]">{`${change.direction === "up" ? "Up" : "Down"} ${change.percent}`}</strong>
        {` ${words}`}
      </span>
    </p>
  );
}
