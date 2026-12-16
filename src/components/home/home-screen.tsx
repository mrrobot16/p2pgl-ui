"use client";

import { SlidersHorizontal } from "lucide-react";
import dynamic from "next/dynamic";
import { useState, type ReactNode } from "react";

import { BankAccountsCard } from "@/components/home/bank-accounts-card";
import { CashFlowCard } from "@/components/home/cash-flow-card";
import { HomeCreateActions, HomeShortcuts } from "@/components/home/home-actions";
import { HomeCard } from "@/components/home/home-card";
import { HomePeriodBar } from "@/components/home/home-period-bar";
import { Button } from "@/components/ui/button";
import { RetryButton } from "@/components/ui/retry-button";
import { HomeCashDocument, HomeDocument, HomeWithWaitingDocument, type HomeCashQuery } from "@/graphql/generated/ledger/home";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { useAllows, useKeyHolder, useShownNavigation } from "@/lib/companies/use-key-holder";
import { useLedgerQueries } from "@/lib/gl-node/use-ledger-query";
import { accountNames } from "@/lib/accounts/account-display";
import { accountsTaking, homeBankAccounts, type HomeAnswer } from "@/lib/home/home-banks";
import { cashPeriods, comparedDates, comparisonWords, greeting, homeCurrencies, numberIn } from "@/lib/home/home-figures";
import { readSettings, settingsStorageKey, type HomeActionKey, type HomeCardKey, type HomeItem, type HomePart, type HomePartKey, type HomeSettings } from "@/lib/home/home-settings";
import { amountsAreZero } from "@/lib/money/amounts";
import { endsBeforeItStarts } from "@/lib/reports/report-period";
import { formatDateRange, todayIsoDate } from "@/lib/reports/dates";
import { EARLIEST_DATE, LATEST_DATE, periodQuery } from "@/lib/reports/report-period";

// Opened by a click: its code waits for one.
const HomeCustomize = dynamic(() => import("@/components/home/home-customize").then((loaded) => loaded.HomeCustomize), { ssr: false });

// They wait for their answer anyway, so their code comes apart, beside the request; a loading card keeps their place.
const loadingCard = (title: string, tallOnPhone = false) => function LoadingCard() {
  return <HomeCard title={title} tallOnPhone={tallOnPhone} loading failure={null} footer={<span className="block h-5" />} />;
};
const ProfitAndLossCard = dynamic(() => import("@/components/home/period-cards").then((loaded) => loaded.ProfitAndLossCard), { ssr: false, loading: loadingCard("Profit & loss") });
const ExpensesCard = dynamic(() => import("@/components/home/period-cards").then((loaded) => loaded.ExpensesCard), { ssr: false, loading: loadingCard("Expenses", true) });

/** The root fields each action and card needs: a key without them all doesn't see it. */
const NEEDED_FIELDS: Record<HomeActionKey | HomeCardKey, readonly string[]> = {
  expense: ["register", "appendTransaction"],
  deposit: ["register", "appendTransaction"],
  check: ["register", "appendTransaction"],
  "journal-entry": ["appendTransaction"],
  account: ["accounts", "openAccount"],
  "profit-and-loss": ["incomeStatements"],
  expenses: ["incomeStatements"],
  "bank-accounts": ["balanceSheet"],
  "cash-flow": ["cashFlowStatements"]
};

const REGISTER_ACTIONS: readonly string[] = ["expense", "deposit", "check"];

function readKept(storageKey: string): HomeSettings {
  try {
    return readSettings(window.localStorage.getItem(storageKey));
  } catch {
    // Storage refused (turned off): Home as it starts.
    return readSettings(null);
  }
}

/** Home's settings, kept in this browser as they change. Read once: the page shows only in the browser, with a company open. */
function useHomeSettings(storageKey: string): [HomeSettings, (changed: Partial<HomeSettings>) => void] {
  const [settings, setSettings] = useState(() => readKept(storageKey));
  function change(changed: Partial<HomeSettings>) {
    const next = { ...settings, ...changed };
    setSettings(next);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Storage refused (full, or turned off): kept for this visit.
    }
  }
  return [settings, change];
}

/** Why a period can't be asked about: gl-node refuses one that ends before it starts. */
function problemWithDates({ period, compareTo, compareDates }: HomeSettings): string | null {
  if (endsBeforeItStarts(period.range)) return "From is after To. Choose an earlier From date.";
  if (compareTo === "custom" && endsBeforeItStarts(compareDates)) return "Compare to: From is after To. Choose an earlier From date.";
  return null;
}

/**
 * Home (docs/parity/home.md): the greeting, shortcuts, *Create actions* and
 * *Business at a glance*, each shown and ordered as *Customize* says. One
 * request for everything but the cash chart, which needs its own.
 */
export function HomeScreen() {
  const { active } = useCompanies();
  const keyHolder = useKeyHolder();
  const allows = useAllows();
  const { railLinks, categories } = useShownNavigation();
  const [settings, changeSettings] = useHomeSettings(settingsStorageKey(active?.identifier ?? "", keyHolder?.userId ?? null));
  const [customizing, setCustomizing] = useState(false);

  /** Whether the key may use an action or a card; a part needs one thing in it. */
  function listed(entry: HomePart | HomeItem): boolean {
    if (!("items" in entry)) return NEEDED_FIELDS[entry.key].every(allows);
    return entry.key === "shortcuts" ? categories.length > 0 || railLinks.some((link) => link.identifier === "reports") : entry.items.some(listed);
  }
  const shownItems = settings.parts.filter((part) => part.shown).flatMap((part) => part.items.filter((item) => item.shown && listed(item)).map((item) => item.key));
  const shows = (...keys: readonly string[]) => shownItems.some((item) => keys.includes(item));

  const withPeriod = shows("profit-and-loss", "expenses");
  const withBalances = shows("bank-accounts");
  const withAccounts = withBalances || shows(...REGISTER_ACTIONS);
  const withWaiting = withBalances && allows("connectedBanks") && allows("bankInbox");
  const datesProblem = problemWithDates(settings);
  const compared = comparedDates(settings.period.range, settings.compareTo, settings.compareDates);
  const { from, to } = settings.period.range;
  const withFigures = withPeriod && datesProblem === null;
  const asked = {
    dateLine: formatDateRange(from, to),
    comparing: settings.compareTo !== "none",
    comparedWords: comparisonWords(settings.compareTo, compared),
    reportAddress: `/app/reports/profit-loss${periodQuery(settings.period) === "" ? "" : `?${periodQuery(settings.period)}`}`
  };
  const main = useLedgerQueries(
    withFigures || withAccounts
      ? [
          {
            operation: (withWaiting ? HomeWithWaitingDocument : HomeDocument).toString(),
            variables: {
              periods: withFigures ? [{ from: from ?? EARLIEST_DATE, to: to ?? LATEST_DATE }, ...(compared ? [compared] : [])] : [],
              at: todayIsoDate(),
              withFigures,
              withBalances,
              withBanks: withAccounts && allows("connectedBanks")
            }
          }
        ]
      : [],
    asked
  );
  const answer = (main.data?.[0] as HomeAnswer | undefined) ?? null;
  const months = cashPeriods();
  const cash = useLedgerQueries(shows("cash-flow") ? [{ operation: HomeCashDocument.toString(), variables: { periods: months } }] : []);
  const cashColumns = (cash.data?.[0] as HomeCashQuery | undefined)?.cashFlowStatements ?? null;

  const currencies = homeCurrencies(answer, cashColumns?.map((column) => column.cashAtEnd) ?? []);
  const currency = settings.currency !== null && currencies.includes(settings.currency) ? settings.currency : (currencies[0] ?? "USD");
  const failureOf = (state: { error: unknown; retry: () => void }) => (state.error === null ? null : { message: connectionErrorMessage(state.error, active?.nodeUrl ?? ""), error: state.error, retry: state.retry });
  const mainFailure = failureOf(main);

  function periodCard() {
    const [statement, comparedStatement] = answer?.incomeStatements ?? [];
    return {
      ...(main.askedWith ?? asked),
      statement: statement ?? null,
      comparedStatement: comparedStatement ?? null,
      currency,
      names: accountNames(answer?.accounts ?? []),
      datesProblem,
      stale: main.loading && answer !== null && datesProblem === null,
      failure: mainFailure
    };
  }

  function card(key: string): ReactNode {
    switch (key) {
      case "profit-and-loss":
        return <ProfitAndLossCard key={key} {...periodCard()} />;
      case "expenses":
        return <ExpensesCard key={key} {...periodCard()} />;
      case "bank-accounts":
        // An answer from before the card was shown holds no balances.
        return <BankAccountsCard key={key} accounts={answer?.balanceSheet ? homeBankAccounts(answer) : null} exact={answer?.balanceSheet?.exact ?? true} stale={false} failure={mainFailure} />;
      case "cash-flow":
        return (
          <CashFlowCard
            key={key}
            points={cashColumns ? cashColumns.map((column, index) => ({ date: months[index].to, number: numberIn(column.cashAtEnd, currency) })) : null}
            empty={cashColumns?.every((column) => amountsAreZero(column.cashAtEnd)) ?? false}
            exact={cashColumns?.every((column) => column.exact) ?? true}
            currency={currency}
            stale={false}
            failure={failureOf(cash)}
          />
        );
    }
    return null;
  }

  const parts: Record<HomePartKey, (items: HomePart["items"]) => ReactNode> = {
    shortcuts: () => <HomeShortcuts />,
    "create-actions": (items) => (
      <>
        <HomeCreateActions
          actions={items.map((item) => item.key as HomeActionKey)}
          accountsFor={(action) => (answer ? accountsTaking(action, answer) : null)}
          names={accountNames(answer?.accounts ?? [])}
          canAddAccount={allows("openAccount")}
        />
        {/* With no card to say it, the failure that keeps the actions waiting is said here. */}
        {mainFailure && !withPeriod && !withBalances ? (
          <div role="alert" className="mt-3 flex flex-wrap items-center gap-3 text-sm text-[var(--color-negative)]">
            {mainFailure.message}
            <RetryButton error={mainFailure.error} onRetry={mainFailure.retry} />
          </div>
        ) : null}
      </>
    ),
    glance: (items) => (
      <section aria-labelledby="business-at-a-glance">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <h2 id="business-at-a-glance" className="text-xl font-semibold text-[var(--color-text-global)]">
            Business at a glance
          </h2>
          <HomePeriodBar settings={settings} onChange={changeSettings} withPeriod={withPeriod} currencies={withPeriod || shows("cash-flow") ? currencies : []} currency={currency} compared={compared} />
        </div>
        <div className="flex flex-wrap gap-4">{items.map((item) => card(item.key))}</div>
      </section>
    )
  };

  return (
    <main className="min-h-full bg-[var(--color-container-background-accent)] p-5">
      <div className="mb-2 flex justify-end">
        <Button variant="ghost" size="sm" iconLeft={SlidersHorizontal} onClick={() => setCustomizing(true)}>
          Customize
        </Button>
      </div>
      <h1 className="mb-6 text-balance break-words text-center text-4xl font-semibold text-[var(--color-text-global)] md:text-5xl">{greeting(new Date().getHours(), keyHolder?.role === "OPERATOR" ? null : (keyHolder?.name ?? null))}</h1>
      <div className="flex flex-col gap-8">
        {settings.parts
          .filter((part) => part.shown && listed(part))
          .map((part) => {
            const items = part.items.filter((item) => item.shown && listed(item));
            return part.key === "shortcuts" || items.length > 0 ? <div key={part.key}>{parts[part.key](items)}</div> : null;
          })}
      </div>

      {customizing ? (
        <HomeCustomize
          parts={settings.parts}
          listed={listed}
          onClose={() => setCustomizing(false)}
          onSave={(chosen) => {
            changeSettings({ parts: chosen });
            setCustomizing(false);
          }}
        />
      ) : null}
    </main>
  );
}
