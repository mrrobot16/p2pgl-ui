import dynamic from "next/dynamic";
import Link from "next/link";

import type { CashPoint } from "@/components/home/cash-chart";
import { CardMessage, HOME_LINK, HomeCard, Rounded } from "@/components/home/home-card";
import { formatAmount } from "@/lib/money/format-amount";

// The chart waits for its answer anyway, so its code comes apart; its place is kept.
const CashChart = dynamic(() => import("@/components/home/cash-chart").then((loaded) => loaded.CashChart), { ssr: false, loading: () => <div className="flex-1" /> });

type CashFlowCardProperties = {
  /** The last 11 month ends and today; null while loading. */
  points: readonly CashPoint[] | null;
  /** No cash in any currency. */
  empty: boolean;
  exact: boolean;
  currency: string;
  stale: boolean;
  failure: { message: string; error: unknown; retry: () => void } | null;
};

/** *Cash flow*: today's cash, and what it was at the end of each of the last 11 months. */
export function CashFlowCard({ points, empty, exact, currency, stale, failure }: CashFlowCardProperties) {
  return (
    <HomeCard
      title="Cash flow"
      note="Last 12 months"
      wide
      loading={points === null}
      stale={stale}
      failure={failure}
      footer={
        <Link href="/app/reports/cash-flows" className={HOME_LINK}>
          View cash flow
        </Link>
      }
    >
      {points === null || empty ? (
        <CardMessage>No cash yet.</CardMessage>
      ) : (
        <>
          <p className="text-sm text-[var(--color-text-primary)]">{"Today's cash balance"}</p>
          <p className="break-words text-3xl font-semibold tabular-nums text-[var(--color-text-global)]">
            {formatAmount({ number: points[points.length - 1].number, currency })}
            <Rounded exact={exact} />
          </p>
          <CashChart points={points} currency={currency} />
        </>
      )}
    </HomeCard>
  );
}
