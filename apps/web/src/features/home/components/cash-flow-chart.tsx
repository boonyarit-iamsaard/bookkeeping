import { TREND_SERIES } from "@/features/reports/components/trend-chart";
import {
  formatReportMonth,
  formatReportMonthShort,
} from "@/features/reports/report-month";
import type { TrendPoint } from "@/features/reports/trend-series";
import { chartMarkClass } from "@/shared/components/chart/chart-series";
import { scaleBars, toPercent } from "@/shared/helpers/bar-scale";
import { cn } from "@/shared/helpers/cn";

interface CashFlowChartProps {
  points: readonly TrendPoint[];
  selected: TrendPoint["month"];
  onChoose: (month: TrendPoint["month"]) => void;
}

const BAR_STYLE = {
  columns: "gap-1.5",
  track: "w-[56%] max-w-20 gap-1",
  positive: "rounded-t-[4px]",
  negative: "rounded-b-[4px]",
} as const;

/**
 * Income against Net expenses for each of the six months, as slim grouped
 * bars on dashed guides from one zero line. Each month is a button that
 * chooses it; the bars are decorative and a table reads the exact figures.
 * It fills the height its card gives it.
 */
export function CashFlowChart({
  points,
  selected,
  onChoose,
}: Readonly<CashFlowChartProps>) {
  const barStyle = BAR_STYLE;
  const { zero, bars } = scaleBars(
    points.flatMap((point) => [point.income, point.netExpenses]),
  );
  return (
    <fieldset className="m-0 flex min-w-0 flex-1 flex-col border-0 p-0">
      <legend className="sr-only">Choose a month to read</legend>
      <div
        className={cn(
          "relative flex min-h-56 min-w-0 flex-1 items-stretch",
          barStyle.columns,
        )}
      >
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
          const isSelected = point.month === selected;
          return (
            <button
              key={point.month}
              type="button"
              aria-pressed={isSelected}
              aria-label={`Show ${formatReportMonth(point.month)}`}
              onClick={() => onChoose(point.month)}
              onMouseEnter={() => onChoose(point.month)}
              className={cn(
                "focus-visible:ring-ring/45 flex min-w-0 flex-1 flex-col items-center gap-2 rounded-lg pt-2 pb-1.5 text-xs leading-tight transition-colors duration-150 outline-none focus-visible:ring-[3px] motion-reduce:transition-none",
                isSelected
                  ? "bg-accent/70 text-foreground font-semibold"
                  : "text-muted-foreground hover:bg-accent/40",
              )}
            >
              {point.empty && (
                <span
                  aria-hidden="true"
                  className="text-muted-foreground flex flex-1 items-end pb-1 text-xs font-normal"
                >
                  No activity
                </span>
              )}
              <span
                aria-hidden="true"
                className={cn(
                  "grid flex-1 grid-cols-2",
                  barStyle.track,
                  point.empty && "hidden",
                )}
              >
                {TREND_SERIES.map((series, seriesIndex) => {
                  const bar = bars[index * TREND_SERIES.length + seriesIndex];
                  return (
                    <span key={series.key} className="relative h-full">
                      {bar.length > 0 && (
                        <span
                          className={cn(
                            "ease-out-expo absolute inset-x-0 min-h-1 transition-[height,bottom] duration-300 motion-reduce:transition-none",
                            bar.start < zero
                              ? barStyle.negative
                              : barStyle.positive,
                            chartMarkClass(series.series),
                          )}
                          style={{
                            bottom: toPercent(bar.start),
                            height: toPercent(bar.length),
                          }}
                        />
                      )}
                    </span>
                  );
                })}
              </span>
              <span className="text-center">
                {formatReportMonthShort(point.month)}
                {/* Home's six months end with this one, still being recorded. */}
                {index === points.length - 1 && " · so far"}
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
