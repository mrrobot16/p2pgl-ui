import Link from "next/link";

import { CardMessage, ChangeLine, HOME_LINK, HomeCard, Rounded } from "@/components/home/home-card";
import { changeFrom, periodFigures, type ExpenseSlice, type IncomeStatement } from "@/lib/home/period-figures";
import { formatAmount } from "@/lib/money/format-amount";
import type { AccountNames } from "@/lib/accounts/account-display";

/** What both cards of the period need; `statement` is null while nothing has been read. */
export type PeriodCardProperties = {
  statement: IncomeStatement | null;
  /** The period compared with; null without one. */
  comparedStatement: IncomeStatement | null;
  /** Whether a comparison was asked for: with none to make, the card says so. */
  comparing: boolean;
  comparedWords: string;
  currency: string;
  /** The names the accounts show, as typed. */
  names: AccountNames;
  dateLine: string;
  /** Why the dates chosen can't be asked; nothing was. */
  datesProblem: string | null;
  reportAddress: string;
  stale: boolean;
  failure: { message: string; error: unknown; retry: () => void } | null;
};

function cardFrame({ dateLine, datesProblem, reportAddress, stale, failure, statement }: PeriodCardProperties) {
  return {
    note: datesProblem === null ? dateLine : undefined,
    loading: statement === null && datesProblem === null,
    stale,
    failure,
    footer: (
      <Link href={reportAddress} className={HOME_LINK}>
        View full report
      </Link>
    )
  };
}

/** A bar's length against the longer of the two, in percent (its pixels only: the figure beside it is exact). */
function barLength(value: string, other: string): number {
  const longest = Math.max(Math.abs(Number(value)), Math.abs(Number(other)));
  return longest === 0 ? 0 : (Math.max(0, Number(value)) / longest) * 100;
}

function FlowBar({ label, amount, length, color }: { label: string; amount: string; length: number; color: string }) {
  return (
    <div>
      <dt className="text-sm text-[var(--color-text-primary)]">{label}</dt>
      <dd>
        <span className="text-base font-semibold tabular-nums text-[var(--color-text-global)]">{amount}</span>
        <span aria-hidden="true" className="mt-1.5 block h-4 rounded bg-[var(--color-container-background-accent)]">
          <span className={`block h-full rounded ${color}`} style={{ width: `${length}%` }} />
        </span>
      </dd>
    </div>
  );
}

const ROUNDED_NOTE = "The node rounded some figures, so they aren't added up here: adding rounded figures up could be off.";

/** *Profit & loss*: gl-node's net, its change, and Income and Expenses with their bars. */
export function ProfitAndLossCard(properties: PeriodCardProperties) {
  const { statement, comparedStatement, comparing, comparedWords, currency, names, datesProblem } = properties;
  const figures = statement && periodFigures(statement, currency, names);
  const compared = comparedStatement && periodFigures(comparedStatement, currency, names);
  return (
    <HomeCard title="Profit & loss" {...cardFrame(properties)}>
      {datesProblem !== null || figures === null ? (
        <CardMessage>{datesProblem}</CardMessage>
      ) : figures.empty ? (
        <CardMessage>No entries in this period.</CardMessage>
      ) : (
        <>
          <p className="text-sm text-[var(--color-text-primary)]">Net profit</p>
          <p className="break-words text-3xl font-semibold tabular-nums text-[var(--color-text-global)]">
            {formatAmount({ number: figures.net, currency })}
            <Rounded exact={figures.sums !== null} />
          </p>
          {figures.sums === null ? (
            <p className="mt-4 text-sm text-[var(--color-text-primary)]">{ROUNDED_NOTE}</p>
          ) : (
            <>
              {comparing ? <ChangeLine change={compared?.sums ? changeFrom(figures.net, compared.net) : null} words={comparedWords} goodWhen="up" /> : null}
              <dl className="mt-5 flex flex-col gap-4">
                <FlowBar label="Income" amount={formatAmount({ number: figures.sums.income, currency })} length={barLength(figures.sums.income, figures.sums.expenses)} color="bg-[var(--color-ui-primary)]" />
                <FlowBar label="Expenses" amount={formatAmount({ number: figures.sums.expenses, currency })} length={barLength(figures.sums.expenses, figures.sums.income)} color="bg-orange-500" />
              </dl>
            </>
          )}
        </>
      )}
    </HomeCard>
  );
}

// The old app's donut colours, its amber one step darker so it reads on both themes; grey is always *Other*.
const SLICE_COLORS = ["#16a34a", "#0ea5e9", "#d98a06", "#a855f7", "#ef4444"];
const OTHER_COLOR = "#94a3b8";

function sliceColor(slice: ExpenseSlice, index: number): string {
  return slice.key === "other" ? OTHER_COLOR : SLICE_COLORS[index];
}

const RADIUS = 38;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const GAP = 1.5;

/** The donut; the list beside it says the same in words, so it's hidden from screen readers. */
function Donut({ slices }: { slices: readonly ExpenseSlice[] }) {
  const arcs = slices.map((slice, index) => ({ key: slice.key, color: sliceColor(slice, index), size: Math.max(0, Number(slice.number)) })).filter((arc) => arc.size > 0);
  const total = arcs.reduce((sum, arc) => sum + arc.size, 0);
  const gap = arcs.length > 1 ? GAP : 0;
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className="h-28 w-28 shrink-0 -rotate-90">
      {arcs.map((arc, index) => {
        const before = arcs.slice(0, index).reduce((sum, earlier) => sum + earlier.size, 0);
        const length = Math.max((arc.size / total) * CIRCUMFERENCE - gap, 0.5);
        return (
          <circle
            key={arc.key}
            cx="50"
            cy="50"
            r={RADIUS}
            fill="none"
            stroke={arc.color}
            strokeWidth="20"
            strokeDasharray={`${length} ${CIRCUMFERENCE - length}`}
            strokeDashoffset={-(before / total) * CIRCUMFERENCE}
          />
        );
      })}
    </svg>
  );
}

/** *Expenses*: what was spent, its change, and the five largest accounts with *Other*. */
export function ExpensesCard(properties: PeriodCardProperties) {
  const { statement, comparedStatement, comparing, comparedWords, currency, names, datesProblem } = properties;
  const figures = statement && periodFigures(statement, currency, names);
  const compared = comparedStatement && periodFigures(comparedStatement, currency, names);
  return (
    <HomeCard title="Expenses" tallOnPhone {...cardFrame(properties)}>
      {datesProblem !== null || figures === null ? (
        <CardMessage>{datesProblem}</CardMessage>
      ) : figures.empty ? (
        <CardMessage>No entries in this period.</CardMessage>
      ) : figures.sums === null ? (
        <CardMessage>{ROUNDED_NOTE}</CardMessage>
      ) : (
        <>
          <p className="text-sm text-[var(--color-text-primary)]">Spending</p>
          <p className="break-words text-3xl font-semibold tabular-nums text-[var(--color-text-global)]">{formatAmount({ number: figures.sums.expenses, currency })}</p>
          {comparing ? <ChangeLine change={compared?.sums ? changeFrom(figures.sums.expenses, compared.sums.expenses) : null} words={comparedWords} goodWhen="down" /> : null}
          {figures.sums.slices.length > 0 ? (
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-4">
              <Donut slices={figures.sums.slices} />
              <ul aria-label="Largest expenses" className="flex min-w-0 flex-1 basis-44 flex-col gap-1.5 text-xs">
                {figures.sums.slices.map((slice, index) => (
                  <li key={slice.key} className="flex items-center gap-1.5">
                    <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: sliceColor(slice, index) }} />
                    <span className="min-w-0 flex-1 truncate text-[var(--color-text-primary)]" title={slice.label}>
                      {slice.label}
                    </span>
                    <span className="tabular-nums text-[var(--color-text-global)]">{formatAmount({ number: slice.number, currency })}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      )}
    </HomeCard>
  );
}
