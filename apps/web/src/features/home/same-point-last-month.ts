import type { CalendarDate } from "@bookkeeping/domain/dates";
import { addDays } from "@bookkeeping/domain/dates";
import {
  formatReportMonthShort,
  reportMonthOf,
} from "@/features/reports/report-month";
import { trendMonths } from "@/features/reports/trend-series";

export interface DateRange {
  start: CalendarDate;
  end: CalendarDate;
}

/**
 * The Same point last month for `today`: last Report month from its first day
 * to today's day of the month, or to its last day when that month is shorter.
 */
export function samePointLastMonth(today: CalendarDate): DateRange {
  const [lastMonth] = trendMonths(today.slice(0, 7), 2);
  // Day 0 of the following month is the last day of `lastMonth`.
  const [year, month] = lastMonth.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(Number(today.slice(8, 10)), lastDay);
  return {
    start: `${lastMonth}-01`,
    end: `${lastMonth}-${String(day).padStart(2, "0")}`,
  };
}

/**
 * A comparison range as Home names it: "1–13 Nov", "1 Nov", or "Nov" when it
 * is the whole month.
 */
export function formatComparisonRange({ start, end }: DateRange): string {
  const month = formatReportMonthShort(reportMonthOf(start));
  if (reportMonthOf(addDays(end, 1)) !== reportMonthOf(end)) {
    return month;
  }
  const [first, last] = [start, end].map((date) => Number(date.slice(8, 10)));
  return first === last ? `${first} ${month}` : `${first}–${last} ${month}`;
}
