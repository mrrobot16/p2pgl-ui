import type { ProjectFiguresQuery } from "@/graphql/generated/ledger/projects";
import { addAmounts, negateAmounts, type Amount, type Amounts } from "@/lib/money/amounts";
import { joinParameters } from "@/lib/navigation/list-address";
import { PROJECT_PARAMETER } from "@/lib/projects/projects";
import { REPORT_PERIODS, periodQuery, type PeriodChoices, type PeriodFilter } from "@/lib/reports/report-period";

/** The page's *Report period*: the reports' choices, starting on *All dates* (the maintainer, 2026-12-15). */
export const PROJECT_PERIOD_CHOICES: PeriodChoices = { options: REPORT_PERIODS, defaultPeriod: "all_dates" };

/** Where a project's name leads: the report by project on it alone, for the page's period. */
export function projectReportAddress(identifier: string, period: PeriodFilter): string {
  return `/app/reports/by-project?${joinParameters(periodQuery(period), new URLSearchParams({ [PROJECT_PARAMETER]: identifier }).toString())}`;
}

/**
 * A project's figures on the Projects page (docs/parity/projects.md, part
 * 3), as shown: income and profit positive. Income and expenses add up
 * the rows of the project's part of one answer, each currency on its own,
 * and are null where gl-node rounded a figure (docs/plan.md, *Report
 * totals*); profit is gl-node's own net.
 */
export type ProjectFigures = { income: Amount[] | null; expenses: Amount[] | null; profit: Amounts };

/** A project with no income or expense in the period: the answer has no part for it. */
export const NO_FIGURES: ProjectFigures = { income: [], expenses: [], profit: [] };

type Groups = ProjectFiguresQuery["groupedIncomeStatement"]["groups"];

/** Each project's figures by its id; the lines without a project aren't a row of the page. */
export function projectFigures(groups: Groups): Map<string, ProjectFigures> {
  const figures = new Map<string, ProjectFigures>();
  for (const group of groups) {
    if (group.value === null) continue;
    figures.set(group.value, {
      // Income is stored negative.
      income: group.exact ? negateAmounts(addAmounts(...group.income.map((row) => row.balances))) : null,
      expenses: group.exact ? addAmounts(...group.expenses.map((row) => row.balances)) : null,
      profit: group.net
    });
  }
  return figures;
}
