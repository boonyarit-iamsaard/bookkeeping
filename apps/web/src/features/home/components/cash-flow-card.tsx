import type { CalendarDate } from "@bookkeeping/domain/dates";
import { useQueries, useSuspenseQueries } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { presentApiMoney } from "@/core/api/money";
import { createHomeQueryPlan } from "@/features/home/home-queries";
import {
  TREND_CURRENCY,
  TREND_SERIES,
  TrendTable,
  trendSpanWords,
} from "@/features/reports/components/trend-chart";
import {
  formatReportMonth,
  formatReportMonthShort,
  reportMonthOf,
} from "@/features/reports/report-month";
import type { TrendPoint } from "@/features/reports/trend-series";
import { createTrendSeries } from "@/features/reports/trend-series";
import { chartMarkClass } from "@/shared/components/chart/chart-series";
import { ChartSwatch } from "@/shared/components/chart/chart-swatch";
import { DashboardCard } from "@/shared/components/dashboard-card";
import { sectionLinkClass } from "@/shared/components/list-section";
import { Money } from "@/shared/components/money";
import { SegmentedControl } from "@/shared/components/ui/segmented-control";
import { scaleBars, toPercent } from "@/shared/helpers/bar-scale";
import { cn } from "@/shared/helpers/cn";

type Span = "6" | "12";

const SPAN_OPTIONS = [
  { value: "6", label: "6 months" },
  { value: "12", label: "12 months" },
] as const;

interface CashFlowCardProps {
  today: CalendarDate;
}

interface ReadoutProps {
  point: TrendPoint;
}

/** The chosen month's exact figures, read in the card's header. */
function Readout({ point }: Readonly<ReadoutProps>) {
  return (
    <p
      role="status"
      className="text-muted-foreground -mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs"
    >
      <span className="text-foreground font-semibold">
        {formatReportMonth(point.month)}
      </span>
      {point.empty ? (
        <span>No activity</span>
      ) : (
        TREND_SERIES.map((series) => (
          <span key={series.key} className="inline-flex items-center gap-1.5">
            <ChartSwatch series={series.series} />
            <span>{series.label}</span>
            <Money
              amount={presentApiMoney({
                amountInMinorUnits: point[series.key],
                currency: TREND_CURRENCY,
              })}
              className="text-foreground font-semibold"
            />
          </span>
        ))
      )}
    </p>
  );
}

interface MonthColumnsProps {
  points: readonly TrendPoint[];
  selected: TrendPoint;
  onChoose: (month: TrendPoint["month"]) => void;
}

/**
 * Each month as a button holding its slim Income and Net expenses bars, on
 * dashed guides from one zero line. Hovering, clicking or pressing a month
 * reads it in the header; the bars themselves are decorative.
 */
function MonthColumns({
  points,
  selected,
  onChoose,
}: Readonly<MonthColumnsProps>) {
  const { zero, bars } = scaleBars(
    points.flatMap((point) => [point.income, point.netExpenses]),
  );
  return (
    <fieldset className="m-0 my-auto min-w-0 border-0 p-0">
      <legend className="sr-only">Choose a month to read</legend>
      <div className="relative flex h-56 min-w-0 items-stretch gap-1.5">
        <div
          aria-hidden="true"
          // top-2 / bottom-7 leave out the pill top padding and the month labels beneath.
          className="pointer-events-none absolute inset-x-0 top-2 bottom-7 flex flex-col justify-between"
        >
          {["top", "middle", "bottom"].map((guide) => (
            <span
              key={guide}
              className="border-chart-grid/60 border-t border-dashed"
            />
          ))}
          <span
            className="bg-chart-baseline ease-out-expo absolute inset-x-0 h-px transition-[bottom] duration-300 motion-reduce:transition-none"
            style={{ bottom: toPercent(zero) }}
          />
        </div>
        {points.map((point, index) => {
          const isSelected = point.month === selected.month;
          return (
            <button
              key={point.month}
              type="button"
              aria-pressed={isSelected}
              aria-label={`Show ${formatReportMonth(point.month)}`}
              onClick={() => onChoose(point.month)}
              onMouseEnter={() => onChoose(point.month)}
              className={cn(
                "focus-visible:ring-ring/45 flex min-w-0 flex-1 flex-col items-center gap-2 rounded-lg pt-2 pb-1.5 text-[11px] leading-tight outline-none focus-visible:ring-[3px]",
                isSelected
                  ? "bg-accent/70 text-foreground font-semibold"
                  : "text-muted-foreground hover:bg-accent/40",
              )}
            >
              <span aria-hidden="true" className="relative w-7 flex-1">
                {TREND_SERIES.map((series, seriesIndex) => {
                  const bar = bars[index * TREND_SERIES.length + seriesIndex];
                  return (
                    bar.length > 0 && (
                      <span
                        key={series.key}
                        className={cn(
                          "ease-out-expo absolute min-h-1 w-3 rounded-[3px] transition-[height,bottom] duration-300 motion-reduce:transition-none",
                          seriesIndex === 0 ? "left-0.5" : "right-0.5",
                          chartMarkClass(series.series),
                        )}
                        style={{
                          bottom: toPercent(bar.start),
                          height: toPercent(bar.length),
                        }}
                      />
                    )
                  );
                })}
              </span>
              {formatReportMonthShort(point.month)}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/**
 * Income against Net expenses per report month, six or twelve of them, as
 * slim grouped bars with the chosen month read in the header. The six load
 * with Home; while the twelve load, or if they fail, the six stay in place,
 * so the longer trend never takes Home down with it.
 */
export function CashFlowCard({ today }: Readonly<CashFlowCardProps>) {
  const [span, setSpan] = useState<Span>("6");
  const [chosen, setChosen] = useState<TrendPoint["month"] | null>(null);
  const plan = createHomeQueryPlan(today);
  const six = useSuspenseQueries({ queries: plan.trend() });
  const twelve = useQueries({ queries: span === "12" ? plan.trend(12) : [] });
  const twelveShown =
    twelve.length > 0 && twelve.every((query) => query.isSuccess);
  const twelveFailed = twelve.some((query) => query.isError);
  const loading = span === "12" && !twelveShown && !twelveFailed;
  const reports = twelveShown
    ? twelve.map((query) => query.data)
    : six.map((query) => query.data);
  const points = createTrendSeries(
    reports.filter((report) => report !== undefined),
  );
  // The chosen month stays chosen across spans; this month until one is.
  const selected =
    points.find((point) => point.month === chosen) ?? points.at(-1);
  const everyMonthEmpty = points.every((point) => point.empty);
  return (
    <DashboardCard
      headingId="cash-flow-heading"
      heading="Cash flow"
      action={
        <div className="flex items-center gap-4">
          <Link
            to="/reports"
            search={{ month: reportMonthOf(today) }}
            className={sectionLinkClass}
          >
            Reports
            <ArrowRight
              aria-hidden="true"
              strokeWidth={2}
              className="size-3.5"
            />
          </Link>
          <span id="cash-flow-span" className="sr-only">
            Months shown
          </span>
          <SegmentedControl
            options={SPAN_OPTIONS}
            value={span}
            onValueChange={setSpan}
            aria-labelledby="cash-flow-span"
            className="w-48"
          />
        </div>
      }
    >
      {selected && !everyMonthEmpty && <Readout point={selected} />}
      {twelveFailed && (
        <p role="alert" className="text-muted-foreground text-sm">
          Twelve months could not load, so six are shown.{" "}
          <button
            type="button"
            onClick={() => {
              for (const query of twelve) {
                if (query.isError) {
                  void query.refetch();
                }
              }
            }}
            className={sectionLinkClass}
          >
            Try again
          </button>
        </p>
      )}
      {everyMonthEmpty || !selected ? (
        <p className="text-muted-foreground my-auto text-sm">
          Nothing recorded in these {trendSpanWords(points.length)} months.
        </p>
      ) : (
        <div
          aria-busy={loading}
          className={cn("flex flex-1 flex-col", loading && "opacity-60")}
        >
          <TrendTable points={points} />
          <MonthColumns
            points={points}
            selected={selected}
            onChoose={setChosen}
          />
        </div>
      )}
    </DashboardCard>
  );
}
