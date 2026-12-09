import { DateFilterField, FilterSelect } from "@/components/reports/report-filters";
import { HOME_COMPARISONS, type HomeComparison, type HomeSettings } from "@/lib/home/home-settings";
import { REPORT_PERIODS, presetRange, type ReportPeriod } from "@/lib/reports/report-period";

const PERIODS = REPORT_PERIODS.map((period) => (period.value === "custom" ? { value: period.value, label: "Custom dates" } : period));

type HomePeriodBarProperties = {
  settings: HomeSettings;
  onChange: (changed: Partial<HomeSettings>) => void;
  /** Whether a card that follows the period shows. */
  withPeriod: boolean;
  /** The currencies in the books; the menu shows with several. */
  currencies: readonly string[];
  currency: string;
  /** What the period is compared with now: *Custom dates* starts from it. */
  compared: { from: string; to: string } | null;
};

/** One row of filters over the cards: the period, what it's compared with, and the currency. */
export function HomePeriodBar({ settings, onChange, withPeriod, currencies, currency, compared }: HomePeriodBarProperties) {
  const { period, compareTo, compareDates } = settings;

  function choosePeriod(chosen: ReportPeriod) {
    onChange({ period: { period: chosen, range: chosen === "custom" ? period.range : presetRange(chosen) } });
  }
  function chooseComparison(chosen: HomeComparison) {
    onChange(chosen === "custom" ? { compareTo: chosen, compareDates: compared ?? presetRange("last_year") } : { compareTo: chosen });
  }

  return (
    <div className="flex flex-wrap items-end gap-3">
      {withPeriod ? (
        <>
          <FilterSelect label="Period" value={period.period} options={PERIODS} onChange={choosePeriod} />
          {period.period === "custom" ? (
            <div role="group" aria-label="Period dates" className="flex flex-wrap gap-3">
              <DateFilterField label="From" value={period.range.from} allowEmpty onCommit={(from) => onChange({ period: { period: "custom", range: { ...period.range, from } } })} />
              <DateFilterField label="To" value={period.range.to} allowEmpty onCommit={(to) => onChange({ period: { period: "custom", range: { ...period.range, to } } })} />
            </div>
          ) : null}
          <FilterSelect label="Compare to" value={compareTo} options={HOME_COMPARISONS} onChange={chooseComparison} />
          {compareTo === "custom" ? (
            <div role="group" aria-label="Comparison dates" className="flex flex-wrap gap-3">
              <DateFilterField label="From" value={compareDates.from} onCommit={(from) => onChange({ compareDates: { ...compareDates, from } })} />
              <DateFilterField label="To" value={compareDates.to} onCommit={(to) => onChange({ compareDates: { ...compareDates, to } })} />
            </div>
          ) : null}
        </>
      ) : null}
      {currencies.length > 1 ? <FilterSelect label="Currency" value={currency} options={currencies.map((each) => ({ value: each, label: each }))} onChange={(chosen) => onChange({ currency: chosen })} width="w-28" /> : null}
    </div>
  );
}
