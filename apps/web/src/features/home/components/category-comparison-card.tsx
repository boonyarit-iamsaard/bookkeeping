import type { CalendarDate } from "@bookkeeping/domain/dates";
import { useSuspenseQueries, useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { ChangeMark } from "@/features/home/components/month-figure-tile";
import { figureChange } from "@/features/home/figure-change";
import type { CategoryComparisonRow } from "@/features/home/home-category-comparison";
import { compareCategorySpending } from "@/features/home/home-category-comparison";
import { createHomeQueryPlan } from "@/features/home/home-queries";
import {
  formatReportMonth,
  formatReportMonthShort,
} from "@/features/reports/report-month";
import { DashboardCard } from "@/shared/components/dashboard-card";
import { sectionLinkClass } from "@/shared/components/list-section";
import { Money } from "@/shared/components/money";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/components/ui/table";
import { cn } from "@/shared/helpers/cn";
import { pluralize } from "@/shared/helpers/pluralize";

interface CategoryComparisonCardProps {
  today: CalendarDate;
}

// This month's mark is the parent's hue; last month's is the same hue faded, told apart by position and the key.
const MONTH_MARKS = {
  current: "bg-(--hue)",
  previous: "bg-(--hue) opacity-40",
} as const;

function hueClass(
  row: Readonly<Pick<CategoryComparisonRow, "isUncategorized">>,
) {
  return cn(row.isUncategorized && "chart-hatch");
}

/** The key is the bar itself in the neutral hue: hue names categories, not months. */
interface MonthKeyProps {
  label: string;
  mark: string;
}

function MonthKey({ label, mark }: Readonly<MonthKeyProps>) {
  return (
    <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
      <span
        aria-hidden="true"
        data-hue="neutral"
        className={cn("h-2.5 w-3.5 rounded-[3px]", mark)}
      />
      {label}
    </span>
  );
}

interface ComparisonBarsProps {
  row: CategoryComparisonRow;
  /** False in the calendar's first month, which has no month before it. */
  hasPrevious: boolean;
}

function ComparisonBars({ row, hasPrevious }: Readonly<ComparisonBarsProps>) {
  return (
    <span aria-hidden="true" className="mt-1.5 flex flex-col gap-1">
      {(hasPrevious
        ? (["current", "previous"] as const)
        : (["current"] as const)
      ).map((month) => {
        const share =
          month === "current" ? row.currentShare : row.previousShare;
        return (
          <span
            key={month}
            className={cn(
              "bg-border/45 block rounded-full",
              month === "current" ? "h-2" : "h-1.5",
            )}
          >
            {share > 0 && (
              <span
                className={cn(
                  "block h-full min-w-1 rounded-full",
                  MONTH_MARKS[month],
                  hueClass(row),
                )}
                style={{ width: `${share * 100}%` }}
              />
            )}
          </span>
        );
      })}
    </span>
  );
}

interface ChangeCellProps {
  row: CategoryComparisonRow;
}

function ChangeCell({ row }: Readonly<ChangeCellProps>) {
  return (
    <span className="text-muted-foreground inline-flex items-center gap-1.5">
      <ChangeMark change={figureChange(row.current, row.previous)} />
    </span>
  );
}

/**
 * This month's Category spending against last month's, a row per parent with
 * both months' slim bars on one scale beneath its name and this month's exact
 * figure and change beside it, so the marks themselves are decorative. Last
 * month's figure is on Reports.
 */
export function CategoryComparisonCard({
  today,
}: Readonly<CategoryComparisonCardProps>) {
  const plan = createHomeQueryPlan(today);
  const { data: current } = useSuspenseQuery(plan.categorySpending);
  const previous = useSuspenseQueries({
    queries: plan.lastMonthCategorySpending,
  }).at(0)?.data;
  const month = current.month;
  const previousMonth = previous?.month;
  const { rows, hiddenCount } = compareCategorySpending(
    current,
    previous ?? { ...current, parents: [] },
  );
  const thisMonth = formatReportMonthShort(month);
  const lastMonth = previousMonth && formatReportMonthShort(previousMonth);
  return (
    <DashboardCard
      headingId="home-categories-heading"
      heading="Spending by category"
      action={
        rows.length > 0 && (
          <span className="flex items-center gap-3">
            <MonthKey label={thisMonth} mark={MONTH_MARKS.current} />
            {lastMonth && (
              <MonthKey label={lastMonth} mark={MONTH_MARKS.previous} />
            )}
          </span>
        )
      }
    >
      {rows.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          No spending in {formatReportMonth(month)}
          {previousMonth && ` or ${formatReportMonth(previousMonth)}`}.
        </p>
      ) : (
        <Table aria-label="Spending by category, this month against last month">
          <TableHeader>
            <TableRow>
              <TableHead className="w-full">Category</TableHead>
              <TableHead className="text-right">This month</TableHead>
              {lastMonth && (
                <TableHead className="text-right">Change</TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow
                key={row.id}
                data-category-spending={row.name}
                data-hue={row.color}
              >
                <TableCell className="max-w-0 align-top">
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "size-2.5 shrink-0 rounded-[3px]",
                        MONTH_MARKS.current,
                        hueClass(row),
                      )}
                    />
                    <span className="truncate">{row.name}</span>
                  </span>
                  <ComparisonBars row={row} hasPrevious={Boolean(lastMonth)} />
                </TableCell>
                <TableCell className="text-right align-top text-sm font-semibold">
                  <Money amount={row.current} />
                </TableCell>
                {lastMonth && (
                  <TableCell className="text-right align-top text-xs/5">
                    <ChangeCell row={row} />
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {hiddenCount > 0 && (
        <Link
          to="/reports"
          search={{ month }}
          className={`${sectionLinkClass} mt-auto self-start`}
        >
          {pluralize(hiddenCount, ["more category", "more categories"])} in{" "}
          {formatReportMonth(month)}
          <ArrowRight aria-hidden="true" strokeWidth={2} className="size-3.5" />
        </Link>
      )}
    </DashboardCard>
  );
}
