import type { CalendarDate } from "@bookkeeping/domain/dates";
import { reportQueries } from "@/core/api/queries";
import { reportMonthOf } from "@/features/reports/report-month";
import { samePointLastMonth } from "@/features/reports/same-point-last-month";
import { trendMonths } from "@/features/reports/trend-series";

/**
 * A month's figures and Category spending, and what they are compared with
 * (ADR 0023): this month against the Same point last month, a finished month
 * against the whole month before. Shared by Home and Reports.
 */
export function createMonthComparisonQueries(
  today: CalendarDate,
  month: string,
) {
  const [previousMonth] = trendMonths(month, 2);
  const samePoint = samePointLastMonth(today);
  const isThisMonth = month === reportMonthOf(today);
  return {
    report: reportQueries.monthly(month),
    categorySpending: reportQueries.categorySpending(month),
    samePoint: isThisMonth
      ? {
          range: samePoint,
          report: reportQueries.range(samePoint.start, samePoint.end),
          categorySpending: reportQueries.rangeCategorySpending(
            samePoint.start,
            samePoint.end,
          ),
        }
      : null,
    previousMonth: isThisMonth
      ? null
      : {
          report: reportQueries.monthly(previousMonth),
          categorySpending: reportQueries.categorySpending(previousMonth),
        },
  };
}
