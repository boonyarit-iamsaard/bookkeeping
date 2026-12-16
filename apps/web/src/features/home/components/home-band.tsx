import type { CalendarDate } from "@bookkeeping/domain/dates";
import { useSuspenseQueries } from "@tanstack/react-query";
import { useId } from "react";
import type { ApiMoney } from "@/core/api/money";
import { parseApiMoney, presentApiMoney } from "@/core/api/money";
import type { components } from "@/core/api/openapi.gen";
import { createHomeQueryPlan } from "@/features/home/home-queries";
import {
  SPARKLINE_HEIGHT,
  SPARKLINE_WIDTH,
  sparklinePaths,
} from "@/features/home/sparkline";
import { ChangeMark } from "@/features/reports/components/change-mark";
import { figureChange } from "@/features/reports/figure-change";
import { useMonthComparison } from "@/features/reports/hooks/use-month-comparison";
import { REPORT_FIGURE_LABELS } from "@/features/reports/report-labels";
import {
  formatReportMonthShort,
  reportMonthOf,
} from "@/features/reports/report-month";
import { walletCountLabel } from "@/features/wallets/wallet-labels";
import { Money } from "@/shared/components/money";

type TotalBalanceSplit = components["schemas"]["TotalBalanceSplit"];

const BAND_FIGURES = ["income", "netExpenses", "net"] as const;
type BandFigure = (typeof BAND_FIGURES)[number];

interface SparklineProps {
  values: readonly (bigint | null)[];
}

/** A faint line behind a figure: its last six months, decorative. */
function Sparkline({ values }: Readonly<SparklineProps>) {
  const { solid, dashed } = sparklinePaths(values);
  const stroke = {
    vectorEffect: "non-scaling-stroke",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.5,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  } as const;
  return (
    <svg
      aria-hidden="true"
      data-sparkline
      viewBox={`0 0 ${SPARKLINE_WIDTH} ${SPARKLINE_HEIGHT}`}
      preserveAspectRatio="none"
      className="text-hero-muted pointer-events-none absolute inset-x-0 -bottom-5 h-14 w-full opacity-30"
    >
      {solid.map((path) => (
        <path key={path} d={path} {...stroke} />
      ))}
      {dashed && <path d={dashed} {...stroke} strokeDasharray="3 3" />}
    </svg>
  );
}

interface BandFigureProps {
  figure: BandFigure;
  amount: ApiMoney;
  monthName: string;
  values: readonly (bigint | null)[];
  previous: { amount: ApiMoney; label: string } | null;
  first?: boolean;
}

function BandFigureCell({
  figure,
  amount,
  monthName,
  values,
  previous,
  first = false,
}: Readonly<BandFigureProps>) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className={
        first
          ? "border-hero-foreground/12 relative min-w-0 @[64rem]:border-l @[64rem]:pl-6"
          : "border-hero-foreground/12 relative min-w-0 border-l pl-6"
      }
    >
      <Sparkline values={values} />
      <h3 id={headingId} className="text-hero-muted relative text-xs">
        {REPORT_FIGURE_LABELS[figure]}
        <span aria-hidden="true"> · {monthName}</span>
      </h3>
      <p className="relative mt-1.5 text-lg leading-tight font-[650] tracking-[-0.012em]">
        <Money amount={amount} className="font-[650]" />
      </p>
      {previous && (
        <p className="text-hero-muted relative mt-1 flex items-center gap-1.5 text-xs">
          <ChangeMark
            change={figureChange(amount, previous.amount)}
            since={previous.label}
          />
        </p>
      )}
    </section>
  );
}

interface HomeBandProps {
  today: CalendarDate;
  balance: Readonly<TotalBalanceSplit>;
}

/**
 * The Midnight band: Spendable with what Savings wallets hold beneath it,
 * then the Report month's Income, Net expenses and Net, each against the Same
 * point last month (ADR 0023) over a faint line of the last six months.
 */
export function HomeBand({ today, balance }: Readonly<HomeBandProps>) {
  const month = reportMonthOf(today);
  const { report, previous } = useMonthComparison(today, month);
  const trend = useSuspenseQueries({
    queries: createHomeQueryPlan(today).trend,
  }).map((query) => query.data);
  const zero = presentApiMoney({
    amountInMinorUnits: 0n,
    currency: report.income.currency,
  });
  // With no Spendable wallet, or no wallet at all, nothing is spendable.
  const spendable = balance.spendable ?? zero;
  const monthName = formatReportMonthShort(month);
  return (
    <section
      aria-labelledby="home-month-heading"
      className="bg-hero text-hero-foreground shadow-hero @container overflow-hidden rounded-3xl px-7 py-5.5"
    >
      <h2 id="home-month-heading" className="sr-only">
        Balances and this month
      </h2>
      <div className="grid grid-cols-3 items-end gap-x-6 gap-y-5 @[64rem]:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))]">
        <section
          aria-labelledby="spendable-heading"
          className="border-hero-foreground/12 col-span-3 min-w-0 border-b pb-5 @[64rem]:col-span-1 @[64rem]:border-b-0 @[64rem]:pb-0"
        >
          <h3 id="spendable-heading" className="text-hero-muted text-sm">
            Spendable
            <span aria-hidden="true">
              {" "}
              · across {walletCountLabel(balance.spendableWalletCount)}
            </span>
          </h3>
          <p className="mt-1.5 text-4xl leading-none font-bold tracking-[-0.03em]">
            <Money amount={spendable} display className="font-bold" />
          </p>
          {balance.savingsWalletCount > 0 && balance.setAside && (
            <p className="text-hero-muted mt-2 text-xs">
              Set aside{" "}
              <Money
                amount={balance.setAside}
                className="text-hero-foreground font-semibold"
              />
            </p>
          )}
        </section>
        {BAND_FIGURES.map((figure, index) => (
          <BandFigureCell
            key={figure}
            figure={figure}
            amount={report[figure]}
            monthName={monthName}
            first={index === 0}
            values={trend.map((month) =>
              month.transactionCount === 0
                ? null
                : parseApiMoney(month[figure]),
            )}
            previous={
              previous && {
                amount: previous.report[figure],
                label: previous.label,
              }
            }
          />
        ))}
      </div>
    </section>
  );
}
