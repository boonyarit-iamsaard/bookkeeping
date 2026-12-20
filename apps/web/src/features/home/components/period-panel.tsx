import type { CalendarDate } from "@bookkeeping/domain/dates";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import type { ApiMoney } from "@/core/api/money";
import { parseApiMoney } from "@/core/api/money";
import { createHomeQueryPlan } from "@/features/home/home-queries";
import { compareCategorySpending } from "@/features/reports/category-comparison";
import { ChangeMark } from "@/features/reports/components/change-mark";
import { figureChange } from "@/features/reports/figure-change";
import { useMonthComparison } from "@/features/reports/hooks/use-month-comparison";
import { REPORT_FIGURE_LABELS } from "@/features/reports/report-labels";
import {
  formatReportMonth,
  formatReportMonthShort,
} from "@/features/reports/report-month";
import { RECENT_TRANSACTION_COLUMNS } from "@/features/transactions/components/transaction-columns";
import { DashboardCard } from "@/shared/components/dashboard-card";
import { CompactDataTable } from "@/shared/components/data-table";
import { sectionLinkClass } from "@/shared/components/list-section";
import { Money } from "@/shared/components/money";
import { cn } from "@/shared/helpers/cn";

// A day's rows sit under the day's own heading, so they leave out the date.
const DAY_COLUMNS = RECENT_TRANSACTION_COLUMNS.filter(
  (definition) => definition.id !== "date",
);
// A category's rise this large is emphasized in Ink: ฿1,000 in satang.
const NOTABLE_RISE = 100_000n;

const dayFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
});

/** "2026-12-12" → "Saturday, 12 December". */
function formatDayHeading(date: CalendarDate): string {
  const parts = dayFormatter.formatToParts(new Date(`${date}T00:00:00Z`));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("weekday")}, ${part("day")} ${part("month")}`;
}

interface FigureRowProps {
  label: string;
  amount: ApiMoney;
  previous?: ApiMoney;
  since?: string;
}

function FigureRow({
  label,
  amount,
  previous,
  since,
}: Readonly<FigureRowProps>) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="flex flex-col items-end gap-0.5">
        <Money amount={amount} className="font-semibold whitespace-nowrap" />
        {previous && (
          <span className="text-muted-foreground flex items-center gap-1 text-xs">
            <ChangeMark change={figureChange(amount, previous)} since={since} />
          </span>
        )}
      </span>
    </div>
  );
}

interface DayPanelProps {
  today: CalendarDate;
  date: CalendarDate;
}

/** A day's Net expenses, plus Income and Net when Income is non-zero; a day has no comparison. */
export function DayPanel({ today, date }: Readonly<DayPanelProps>) {
  const plan = createHomeQueryPlan(today);
  const { data: days } = useSuspenseQuery(plan.days);
  const { data: transactions } = useSuspenseQuery(plan.dayTransactions(date));
  const day = days.days.find((entry) => entry.date === date);
  const hasIncome = day !== undefined && parseApiMoney(day.income) !== 0n;
  return (
    <DashboardCard
      headingId="home-period-heading"
      heading={formatDayHeading(date)}
      action={
        transactions.items.length > 0 && (
          <Link
            to="/transactions"
            search={{ from: date, to: date }}
            className={sectionLinkClass}
          >
            View all{" "}
            <span className="sr-only">
              transactions on {formatDayHeading(date)}
            </span>
            <ArrowRight
              aria-hidden="true"
              strokeWidth={2}
              className="size-3.5"
            />
          </Link>
        )
      }
    >
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-muted-foreground text-sm">
            {REPORT_FIGURE_LABELS.netExpenses}
          </span>
          {day && (
            <Money
              amount={day.netExpenses}
              className="text-xl font-bold tracking-[-0.012em] whitespace-nowrap"
            />
          )}
        </div>
        {hasIncome && (
          <>
            <FigureRow
              label={REPORT_FIGURE_LABELS.income}
              amount={day.income}
            />
            <FigureRow label={REPORT_FIGURE_LABELS.net} amount={day.net} />
          </>
        )}
      </div>
      {transactions.items.length === 0 ? (
        <p className="text-muted-foreground text-sm">No transactions yet</p>
      ) : (
        <CompactDataTable
          label={`Transactions on ${formatDayHeading(date)}`}
          columns={DAY_COLUMNS}
          rows={transactions.items}
          rowId={(transaction) => transaction.id}
        />
      )}
    </DashboardCard>
  );
}

interface MonthPanelProps {
  today: CalendarDate;
  month: string;
}

/**
 * A month's Net, Income and Net expenses, then its Category spending, each
 * against the period ADR 0023 names; with no records then, no comparison.
 */
export function MonthPanel({ today, month }: Readonly<MonthPanelProps>) {
  const { report, categorySpending, previous } = useMonthComparison(
    today,
    month,
  );
  const { rows } = compareCategorySpending(
    categorySpending,
    previous?.categorySpending ?? { ...categorySpending, parents: [] },
  );
  const since = previous?.label;
  return (
    <DashboardCard
      headingId="home-period-heading"
      heading={`${formatReportMonth(month)} · ${REPORT_FIGURE_LABELS.net}`}
    >
      <div className="flex flex-col gap-3">
        <Money
          amount={report.net}
          className="text-xl font-bold tracking-[-0.012em] whitespace-nowrap"
        />
        {previous && (
          <p className="text-muted-foreground flex items-center gap-1 text-xs">
            <ChangeMark
              change={figureChange(report.net, previous.report.net)}
              since={since}
            />
          </p>
        )}
        <FigureRow
          label={REPORT_FIGURE_LABELS.income}
          amount={report.income}
          previous={previous?.report.income}
          since={since}
        />
        <FigureRow
          label={REPORT_FIGURE_LABELS.netExpenses}
          amount={report.netExpenses}
          previous={previous?.report.netExpenses}
          since={since}
        />
      </div>
      <section
        aria-labelledby="home-month-categories"
        className="border-border/70 flex flex-col gap-2 border-t pt-4"
      >
        <div className="flex items-baseline justify-between gap-3">
          <h3 id="home-month-categories" className="text-sm font-semibold">
            {formatReportMonthShort(month)} by category
          </h3>
          {since && (
            <span className="text-muted-foreground text-xs">vs {since}</span>
          )}
        </div>
        {rows.length === 0 ? (
          <p className="text-muted-foreground text-sm">No Net expenses</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {rows.map((row) => {
              const change = figureChange(row.current, row.previous);
              const notable =
                change.direction === "up" &&
                parseApiMoney(change.amount) >= NOTABLE_RISE;
              return (
                <li
                  key={row.id}
                  data-category-row
                  className="flex items-center gap-2 text-sm"
                >
                  <span
                    aria-hidden="true"
                    data-hue={row.color}
                    className="size-2 shrink-0 rounded-full bg-(--hue)"
                  />
                  <span className="min-w-0 flex-1 truncate">{row.name}</span>
                  <Money
                    amount={row.current}
                    className="shrink-0 font-semibold whitespace-nowrap"
                  />
                  {previous && (
                    <span
                      className={cn(
                        "flex w-28 shrink-0 items-center justify-end gap-1 text-xs",
                        notable
                          ? "text-foreground font-semibold"
                          : "text-muted-foreground",
                      )}
                    >
                      <ChangeMark change={change} />
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </DashboardCard>
  );
}
