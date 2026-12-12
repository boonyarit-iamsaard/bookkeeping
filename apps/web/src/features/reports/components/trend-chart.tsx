import { useState } from "react";
import { presentApiMoney } from "@/core/api/money";
import {
  formatReportMonth,
  formatReportMonthShort,
} from "@/features/reports/report-month";
import type { TrendPoint } from "@/features/reports/trend-series";
import { chartMarkClass } from "@/shared/components/chart/chart-series";
import { ChartSwatch } from "@/shared/components/chart/chart-swatch";
import { Money } from "@/shared/components/money";
import { scaleBars, toPercent } from "@/shared/helpers/bar-scale";
import { cn } from "@/shared/helpers/cn";

interface TrendChartProps {
  points: readonly TrendPoint[];
}

export const TREND_CURRENCY = "THB";

/** The trend lengths Home and Reports show, in words. */
const TREND_SPAN_WORDS: Partial<Record<number, string>> = {
  6: "six",
  12: "twelve",
};

/** The trend's two series, in the order each month draws them. */
export const TREND_SERIES = [
  { key: "income", label: "Income", series: "income" },
  { key: "netExpenses", label: "Net expenses", series: "expense" },
] as const;

/** The trend's length in words, such as "six". */
export function trendSpanWords(length: number) {
  return TREND_SPAN_WORDS[length] ?? String(length);
}

/** The trend's exact figures as a table for assistive technology. */
interface TrendTableProps {
  points: readonly TrendPoint[];
}

export function TrendTable({ points }: Readonly<TrendTableProps>) {
  // A table ignores the clip of its own sr-only, so a wrapper holds it.
  return (
    <div className="sr-only">
      <table>
        <caption>
          Income and net expenses for each of the last{" "}
          {trendSpanWords(points.length)} months
        </caption>
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col">Income</th>
            <th scope="col">Net expenses</th>
          </tr>
        </thead>
        <tbody>
          {points.map((point) => (
            <tr key={point.month}>
              <th scope="row">{formatReportMonth(point.month)}</th>
              <td>
                <Money
                  amount={presentApiMoney({
                    amountInMinorUnits: point.income,
                    currency: TREND_CURRENCY,
                  })}
                />
              </td>
              <td>
                <Money
                  amount={presentApiMoney({
                    amountInMinorUnits: point.netExpenses,
                    currency: TREND_CURRENCY,
                  })}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * The level 2 chart: Income and Net expenses for the months given, ending at
 * the chosen one, as paired columns from one zero line. A month's exact figures
 * are the readout beneath it, and a table for assistive technology.
 */
export function TrendChart({ points }: Readonly<TrendChartProps>) {
  const span = trendSpanWords(points.length);
  const [chosen, setChosen] = useState(points.length - 1);
  const everyMonthEmpty = points.every((point) => point.empty);
  const selected = points[chosen] ?? points.at(-1);
  const { zero, bars } = scaleBars(
    points.flatMap((point) => [point.income, point.netExpenses]),
  );

  if (everyMonthEmpty || !selected) {
    return (
      <p className="text-muted-foreground text-sm">
        Nothing recorded in these {span} months.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <TrendTable points={points} />
      <div aria-hidden="true" className="relative flex gap-1">
        {points.map((point, index) => (
          <div
            key={point.month}
            className={cn(
              "relative h-44 flex-1 rounded-lg transition-colors duration-150 motion-reduce:transition-none",
              index === chosen && "bg-accent",
            )}
          >
            {TREND_SERIES.map((series, seriesIndex) => {
              const bar = bars[index * TREND_SERIES.length + seriesIndex];
              return (
                bar.length > 0 && (
                  <div
                    key={series.key}
                    className={cn(
                      "ease-out-expo absolute min-h-1 w-[30%] rounded-sm transition-[height,bottom] duration-300 motion-reduce:transition-none",
                      seriesIndex === 0 ? "left-[17%]" : "right-[17%]",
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
          </div>
        ))}
        <div
          className="bg-chart-baseline ease-out-expo pointer-events-none absolute inset-x-0 h-px transition-[bottom] duration-300 motion-reduce:transition-none"
          style={{ bottom: toPercent(zero) }}
        />
      </div>
      <fieldset className="m-0 flex min-w-0 gap-1 border-0 p-0">
        <legend className="sr-only">Choose a month to read</legend>
        {points.map((point, index) => (
          <button
            key={point.month}
            type="button"
            aria-pressed={index === chosen}
            aria-label={`Show ${formatReportMonth(point.month)}`}
            onClick={() => setChosen(index)}
            className={cn(
              "text-muted-foreground hover:bg-accent focus-visible:ring-ring/45 flex min-h-11 flex-1 flex-col items-center justify-center rounded-lg text-xs outline-none focus-visible:ring-[3px]",
              index === chosen && "text-foreground font-bold",
            )}
          >
            {formatReportMonthShort(point.month)}
            {(index === 0 || point.month.endsWith("-01")) && (
              <span className="font-normal">{point.month.slice(0, 4)}</span>
            )}
          </button>
        ))}
      </fieldset>
      <div aria-live="polite" className="flex flex-col gap-2.5 border-t pt-4">
        <p className="text-sm font-semibold">
          {formatReportMonth(selected.month)}
        </p>
        {selected.empty ? (
          <p className="text-muted-foreground text-sm">
            Nothing recorded in this month.
          </p>
        ) : (
          <dl className="flex flex-col gap-2">
            {TREND_SERIES.map((series) => (
              <div
                key={series.key}
                className="flex items-baseline justify-between gap-3"
              >
                <dt className="text-muted-foreground flex items-center gap-2 text-sm">
                  <ChartSwatch series={series.series} />
                  {series.label}
                </dt>
                <dd>
                  <Money
                    amount={presentApiMoney({
                      amountInMinorUnits: selected[series.key],
                      currency: TREND_CURRENCY,
                    })}
                  />
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </div>
  );
}
