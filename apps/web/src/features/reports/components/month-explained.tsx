import type { CalendarDate } from "@bookkeeping/domain/dates";
import { formatCalendarDate } from "@bookkeeping/domain/dates";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ApiMoney } from "@/core/api/money";
import { presentApiMoney } from "@/core/api/money";
import { walletQueries } from "@/core/api/queries";
import { createCategoryBreakdown } from "@/features/reports/category-breakdown";
import { ChangeMark } from "@/features/reports/components/change-mark";
import { SpendingByCategory } from "@/features/reports/components/spending-by-category";
import { figureChange } from "@/features/reports/figure-change";
import { useMonthComparison } from "@/features/reports/hooks/use-month-comparison";
import { REPORT_FIGURE_LABELS } from "@/features/reports/report-labels";
import {
  formatReportMonth,
  reportMonthOf,
} from "@/features/reports/report-month";
import { WalletShareChart } from "@/shared/components/chart/wallet-share-chart";
import { DashboardCard } from "@/shared/components/dashboard-card";
import { Money } from "@/shared/components/money";
import { buttonVariants } from "@/shared/components/ui/button";
import { cn } from "@/shared/helpers/cn";

const BREAKDOWN_FIGURES = ["grossExpenses", "refunds", "netExpenses"] as const;

/** The day a month's balances are read at: its last, or Today while it runs. */
function balanceDateOf(month: string, today: CalendarDate): CalendarDate {
  if (month === reportMonthOf(today)) {
    return today;
  }
  const [year, monthNumber] = month.split("-").map(Number);
  // Day 0 of the following month is the last day of `month`.
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return `${month}-${String(lastDay).padStart(2, "0")}`;
}

interface MonthBalancesCardProps {
  date: CalendarDate;
  isToday: boolean;
}

/** Each Wallet's balance and the Total balance at the end of `date`. */
function MonthBalancesCard({
  date,
  isToday,
}: Readonly<MonthBalancesCardProps>) {
  const { data: wallets } = useSuspenseQuery(
    walletQueries.list({ asOf: date }),
  );
  const { data: current } = useSuspenseQuery(walletQueries.list());
  const total = wallets.balance.total;
  const dateLabel = isToday ? "today" : `on ${formatCalendarDate(date)}`;
  return (
    <DashboardCard
      headingId="month-balances-heading"
      heading={`Balances ${dateLabel}`}
    >
      {current.balance.total === null && (
        <div className="flex flex-col items-start gap-3">
          <p>Add a wallet to begin tracking balances.</p>
          <Link to="/wallets/new" className={buttonVariants({ size: "lg" })}>
            Create wallet
          </Link>
        </div>
      )}
      {current.balance.total !== null && total === null && (
        <p className="text-muted-foreground text-sm">
          No wallet was open {dateLabel}.
        </p>
      )}
      {total !== null && (
        <>
          <WalletShareChart
            shares={wallets.items.map((wallet) => ({
              wallet,
              balance: wallet.balance,
            }))}
          />
          <p
            data-share-total
            className="flex flex-wrap items-baseline justify-between gap-x-3 border-t pt-4 font-semibold"
          >
            Total balance
            <Money amount={total} className="text-lg" />
          </p>
        </>
      )}
    </DashboardCard>
  );
}

interface MonthExplainedProps {
  today: CalendarDate;
  month: string;
}

/**
 * The selected month explained: its Category spending and its breakdown, each
 * against the period ADR 0023 names, and where the money sat at its end.
 */
export function MonthExplained({
  today,
  month,
}: Readonly<MonthExplainedProps>) {
  const { report, categorySpending, previous } = useMonthComparison(
    today,
    month,
  );
  const monthName = formatReportMonth(month);
  const previousSpending = new Map(
    previous?.categorySpending.parents.map((parent) => [
      parent.id,
      parent.spending,
    ]),
  );
  const zero = presentApiMoney({
    amountInMinorUnits: 0n,
    currency: categorySpending.netExpenses.currency,
  });
  const currentIds = new Set(
    categorySpending.parents.map((parent) => parent.id),
  );
  // Parents spent on last month but not this one: often why the month is lower.
  const dropped =
    previous?.categorySpending.parents.filter(
      (parent) => !currentIds.has(parent.id),
    ) ?? [];
  const since = previous && (
    <span className="text-muted-foreground text-sm">vs {previous.label}</span>
  );
  function changeFrom(amount: Readonly<ApiMoney>, before: Readonly<ApiMoney>) {
    return <ChangeMark change={figureChange(amount, before)} />;
  }
  return (
    <div className="grid grid-cols-[minmax(0,7fr)_minmax(0,5fr)] gap-5">
      <DashboardCard
        headingId="month-categories-heading"
        heading={`${monthName} by category`}
        action={since}
      >
        <SpendingByCategory
          breakdown={createCategoryBreakdown(categorySpending)}
          month={monthName}
          changeOf={
            previous
              ? (row) =>
                  changeFrom(row.spending, previousSpending.get(row.id) ?? zero)
              : undefined
          }
        />
        {dropped.length > 0 && (
          <section
            aria-labelledby="month-dropped-heading"
            className="border-border/70 mt-4 border-t pt-3"
          >
            <h3
              id="month-dropped-heading"
              className="text-muted-foreground text-xs font-medium"
            >
              No spending this month
            </h3>
            <ul className="mt-1">
              {dropped.map((parent) => (
                <li
                  key={parent.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 py-1 text-sm"
                >
                  <span className="truncate">{parent.name}</span>
                  <span className="text-muted-foreground text-xs">
                    {changeFrom(zero, parent.spending)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </DashboardCard>
      <div className="flex min-w-0 flex-col gap-5">
        <DashboardCard
          headingId="month-breakdown-heading"
          heading={monthName}
          action={since}
        >
          {report.transactionCount === 0 ? (
            <p className="text-muted-foreground text-sm">
              No income, expenses or refunds recorded in {monthName}.
            </p>
          ) : (
            <dl className="divide-border/70 divide-y">
              {BREAKDOWN_FIGURES.map((key) => (
                <div
                  key={key}
                  data-summary={key}
                  className={cn(
                    "grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 py-3 first:pt-0 last:pb-0",
                    key === "netExpenses" && "font-semibold",
                  )}
                >
                  <dt>{REPORT_FIGURE_LABELS[key]}</dt>
                  <dd className="flex flex-col items-end gap-0.5">
                    <Money amount={report[key]} className="whitespace-nowrap" />
                    {previous && (
                      <span className="text-muted-foreground flex items-center gap-1 text-xs font-normal">
                        {changeFrom(report[key], previous.report[key])}
                      </span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </DashboardCard>
        <MonthBalancesCard
          date={balanceDateOf(month, today)}
          isToday={month === reportMonthOf(today)}
        />
      </div>
    </div>
  );
}
