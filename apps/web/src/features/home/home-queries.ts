import type { CalendarDate } from "@bookkeeping/domain/dates";
import {
  categoryQueries,
  reportQueries,
  transactionQueries,
  walletQueries,
} from "@/core/api/queries";
import { createMonthComparisonQueries } from "@/features/reports/month-comparison-queries";
import { reportMonthOf } from "@/features/reports/report-month";
import { trendMonths } from "@/features/reports/trend-series";

// Enough to confirm what was just recorded; history holds the rest.
const RECENT_TRANSACTION_PAGE_SIZE = "10";
// A day's records beside the calendar; its "View all" link holds the rest.
const DAY_TRANSACTION_PAGE_SIZE = "25";

/** Home's reads for Bangkok's `today`, shared by its loader and screen. */
export function createHomeQueryPlan(today: CalendarDate) {
  const thisMonth = reportMonthOf(today);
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
    /** A month's figures and what they are compared with (ADR 0023). */
    monthComparison(month: string) {
      return createMonthComparisonQueries(today, month);
    },
  };
}
