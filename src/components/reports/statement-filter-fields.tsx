"use client";

import { FilterSelect, PeriodFilters } from "@/components/reports/report-filters";
import { COMPARE_TO_OPTIONS } from "@/lib/reports/report-compare";
import { COLUMNS_BY_OPTIONS } from "@/lib/reports/report-columns";
import type { StatementFilters } from "@/lib/reports/statement-columns";

// Apart from the other report filters, so the pages without these fields (a register, P&L Detail, Transactions) don't load them.
/**
 * A statement's filters (Profit and Loss, Balance Sheet): the period, then
 * *Display columns by* and *Compare to*, as QuickBooks lays them out.
 */
export function StatementFilterFields({ filters, onChange }: { filters: StatementFilters; onChange: (filters: StatementFilters) => void }) {
  return (
    <>
      <PeriodFilters filter={filters.period} onChange={(period) => onChange({ ...filters, period })} />
      <FilterSelect label="Display columns by" value={filters.columnsBy} options={COLUMNS_BY_OPTIONS} onChange={(columnsBy) => onChange({ ...filters, columnsBy })} />
      <FilterSelect label="Compare to" value={filters.compareTo} options={COMPARE_TO_OPTIONS} onChange={(compareTo) => onChange({ ...filters, compareTo })} />
    </>
  );
}
