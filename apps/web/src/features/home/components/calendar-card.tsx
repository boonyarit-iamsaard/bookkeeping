import type { CalendarDate } from "@bookkeeping/domain/dates";
import { formatCalendarDate } from "@bookkeeping/domain/dates";
import { formatMoney, formatMoneyParts } from "@bookkeeping/domain/money";
import { useSuspenseQueries, useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import type { ApiMoney } from "@/core/api/money";
import { parseApiMoney } from "@/core/api/money";
import { CashFlowChart } from "@/features/home/components/cash-flow-chart";
import { createHomeQueryPlan } from "@/features/home/home-queries";
import {
  TREND_SERIES,
  TrendTable,
} from "@/features/reports/components/trend-chart";
import { REPORT_FIGURE_LABELS } from "@/features/reports/report-labels";
import {
  formatReportMonth,
  formatReportMonthShort,
  reportMonthOf,
} from "@/features/reports/report-month";
import { createTrendSeries } from "@/features/reports/trend-series";
import { ChartSwatch } from "@/shared/components/chart/chart-swatch";
import { sectionLinkClass } from "@/shared/components/list-section";
import { SegmentedControl } from "@/shared/components/ui/segmented-control";
import { cn } from "@/shared/helpers/cn";

export type HomeView = "days" | "months";

const VIEW_OPTIONS = [
  { value: "days", label: "Days" },
  { value: "months", label: "Months" },
] as const;

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

// Level 0 is a day with no Net expenses; 1–4 rise with its share of the month's largest.
const HEAT_CLASSES = [
  "bg-muted/40",
  "bg-chart-expense/10",
  "bg-chart-expense/20",
  "bg-chart-expense/35",
  "bg-chart-expense/55",
] as const;

function heatLevel(amount: bigint, largest: bigint): number {
  if (amount <= 0n || largest <= 0n) {
    return 0;
  }
  // Ceiling of 4 × amount / largest, so any spending is at least level 1.
  return Number((4n * amount + largest - 1n) / largest);
}

/** "฿1,235": a cell's figure, rounded to whole baht; its label keeps the satang. */
function wholeBaht(amount: Readonly<ApiMoney>): string {
  const minor = parseApiMoney(amount);
  const rounded = ((minor + (minor < 0n ? -50n : 50n)) / 100n) * 100n;
  const parts = formatMoneyParts({
    amountInMinorUnits: rounded,
    currency: amount.currency,
  });
  return `${parts.sign}${parts.symbol}${parts.whole}`;
}
interface DaysCalendarProps {
  today: CalendarDate;
  selected: CalendarDate;
  onChoose: (date: CalendarDate) => void;
}

/** Monday-first weeks of the Report month, each day a button holding its Net expenses. */
function DaysCalendar({
  today,
  selected,
  onChoose,
}: Readonly<DaysCalendarProps>) {
  const { data } = useSuspenseQuery(createHomeQueryPlan(today).days);
  let largest = 0n;
  for (const day of data.days) {
    const amount = parseApiMoney(day.netExpenses);
    if (amount > largest) {
      largest = amount;
    }
  }
  // getUTCDay counts from Sunday; the week starts on Monday.
  const leading = (new Date(`${data.month}-01T00:00:00Z`).getUTCDay() + 6) % 7;
  return (
    <>
      <fieldset className="m-0 min-w-0 border-0 p-0">
        <legend className="sr-only">Choose a day to read</legend>
        <div className="grid grid-cols-7 gap-1">
          {WEEKDAYS.map((weekday) => (
            <span
              key={weekday}
              aria-hidden="true"
              className="text-muted-foreground pb-1 text-center text-xs font-semibold"
            >
              {weekday}
            </span>
          ))}
          {leading > 0 && (
            <span
              aria-hidden="true"
              style={{ gridColumn: `span ${leading}` }}
            />
          )}
          {data.days.map((day) => {
            const date = day.date;
            const isToday = date === today;
            const isFuture = date > today;
            const amount = parseApiMoney(day.netExpenses);
            const label = isFuture
              ? formatCalendarDate(date)
              : [
                  formatCalendarDate(date),
                  isToday && "today",
                  `Net expenses ${formatMoney({ amountInMinorUnits: amount, currency: day.netExpenses.currency })}`,
                ]
                  .filter(Boolean)
                  .join(", ");
            return (
              <button
                key={date}
                type="button"
                disabled={isFuture}
                data-day={date}
                aria-pressed={isFuture ? undefined : date === selected}
                aria-label={label}
                onClick={() => {
                  if (!isFuture) {
                    onChoose(date);
                  }
                }}
                className={cn(
                  "focus-visible:ring-ring/45 flex h-13 min-w-0 flex-col justify-between rounded-[10px] px-1 py-2 text-left transition-shadow duration-150 outline-none focus-visible:ring-[3px] motion-reduce:transition-none",
                  isFuture
                    ? "border-border cursor-default border border-dashed opacity-60"
                    : cn(
                        "cursor-pointer",
                        HEAT_CLASSES[heatLevel(amount, largest)],
                      ),
                  !isFuture && date === selected && "ring-foreground ring-2",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "text-xs leading-none font-semibold",
                    isToday
                      ? "bg-foreground text-background -mx-1 -my-0.5 self-start rounded-full px-1.5 py-0.5"
                      : "text-muted-foreground",
                  )}
                >
                  {Number(date.slice(8))}
                </span>
                {amount !== 0n && (
                  // shortcut: a day of ฿100,000 or more truncates at 1024; its label and the day panel keep the exact figure. Upgrade if six-figure days are common.
                  <span
                    aria-hidden="true"
                    className="money truncate text-xs font-semibold"
                  >
                    {wholeBaht(day.netExpenses)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="text-muted-foreground mt-3 flex items-center justify-between gap-3 text-xs">
        <span>{REPORT_FIGURE_LABELS.netExpenses}</span>
        <span aria-hidden="true" className="flex items-center gap-1.5">
          Less
          {HEAT_CLASSES.map((heat) => (
            <span key={heat} className={cn("size-3 rounded-[3px]", heat)} />
          ))}
          More
        </span>
      </div>
    </>
  );
}

interface CalendarCardProps {
  today: CalendarDate;
  view: HomeView;
  onViewChange: (view: HomeView) => void;
  selectedDay: CalendarDate;
  onChooseDay: (date: CalendarDate) => void;
  selectedMonth: string;
  onChooseMonth: (month: string) => void;
}

/**
 * The Report month as a calendar of each day's Net expenses, or the last
 * six months as a Cash flow chart. Both views share one cell, the hidden one
 * invisible, so the chart takes the calendar's natural height.
 */
export function CalendarCard({
  today,
  view,
  onViewChange,
  selectedDay,
  onChooseDay,
  selectedMonth,
  onChooseMonth,
}: Readonly<CalendarCardProps>) {
  const plan = createHomeQueryPlan(today);
  const points = createTrendSeries(
    useSuspenseQueries({ queries: plan.trend }).map((query) => query.data),
  );
  const first = points[0]?.month ?? reportMonthOf(today);
  const last = points.at(-1)?.month ?? reportMonthOf(today);
  const heading =
    view === "days"
      ? formatReportMonth(reportMonthOf(today))
      : `Cash flow · ${formatReportMonthShort(first)}–${formatReportMonthShort(last)}`;
  return (
    <section
      aria-labelledby="home-calendar-heading"
      className="bg-card shadow-card flex flex-col gap-4 rounded-2xl p-6"
    >
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
        <h2
          id="home-calendar-heading"
          className="text-lg font-bold tracking-tight"
        >
          {heading}
        </h2>
        <span id="home-view-label" className="sr-only">
          Show
        </span>
        <SegmentedControl
          options={VIEW_OPTIONS}
          value={view}
          onValueChange={onViewChange}
          aria-labelledby="home-view-label"
          className="w-44"
        />
      </div>
      <div className="grid *:col-start-1 *:row-start-1">
        <div className={cn("flex flex-col", view !== "days" && "invisible")}>
          <DaysCalendar
            today={today}
            selected={selectedDay}
            onChoose={onChooseDay}
          />
        </div>
        <div
          className={cn(
            "flex min-h-0 flex-col gap-3",
            view !== "months" && "invisible",
          )}
        >
          <div className="text-muted-foreground flex items-center justify-between gap-3 text-xs">
            <span className="flex items-center gap-3">
              {TREND_SERIES.map((series) => (
                <span
                  key={series.key}
                  className="inline-flex items-center gap-1.5"
                >
                  <ChartSwatch series={series.series} />
                  {series.label}
                </span>
              ))}
            </span>
            <Link
              to="/reports"
              search={{ month: selectedMonth }}
              className={sectionLinkClass}
            >
              Reports
              <ArrowRight
                aria-hidden="true"
                strokeWidth={2}
                className="size-3.5"
              />
            </Link>
          </div>
          <TrendTable points={points} />
          <CashFlowChart
            points={points}
            selected={selectedMonth}
            onChoose={onChooseMonth}
          />
        </div>
      </div>
    </section>
  );
}
