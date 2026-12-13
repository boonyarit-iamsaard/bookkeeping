import type { CalendarDate } from "@bookkeeping/domain/dates";
import {
  categoryQueries,
  reportQueries,
  transactionQueries,
  walletQueries,
} from "@/core/api/queries";
import { samePointLastMonth } from "@/features/home/same-point-last-month";
import { reportMonthOf } from "@/features/reports/report-month";
import { trendMonths } from "@/features/reports/trend-series";

// Enough to confirm what was just recorded; history holds the rest.
const RECENT_TRANSACTION_PAGE_SIZE = "10";
// A day's records beside the calendar; the day's link holds the rest.
const DAY_TRANSACTION_PAGE_SIZE = "25";

/** Home's reads for Bangkok's `today`, shared by its loader and screen. */
export function createHomeQueryPlan(today: CalendarDate) {
  const thisMonth = reportMonthOf(today);
  const samePoint = samePointLastMonth(today);
  return {
    // Recent rows take their category color from this read.
    categories: categoryQueries.list(),
    wallets: walletQueries.list(),
    daily: reportQueries.daily(today),
    monthly: reportQueries.monthly(thisMonth),
    recent: transactionQueries.list({ pageSize: RECENT_TRANSACTION_PAGE_SIZE }),
    /** The desktop band and Months view: six monthly reports, the cache Reports reads. */
    trend: trendMonths(thisMonth).map((month) => reportQueries.monthly(month)),
    /** The desktop calendar's cells. */
    days: reportQueries.days(thisMonth),
    /** A day's records for the desktop day panel. */
    dayTransactions: (date: CalendarDate) =>
      transactionQueries.list({
        from: date,
        to: date,
        pageSize: DAY_TRANSACTION_PAGE_SIZE,
      }),
    /**
     * A month's figures and Category spending, and what they are compared
     * with (ADR 0023): this month against the Same point last month, a
     * finished month against the whole month before, which the calendar's
     * first month lacks.
     */
    monthComparison(month: string) {
      const [previousMonth] = trendMonths(month, 2);
      const isThisMonth = month === thisMonth;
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
        previousMonth:
          isThisMonth || previousMonth === month
            ? null
            : {
                report: reportQueries.monthly(previousMonth),
                categorySpending: reportQueries.categorySpending(previousMonth),
              },
      };
    },
  };
}
