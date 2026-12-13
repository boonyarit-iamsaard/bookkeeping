import type { CalendarDate } from "@bookkeeping/domain/dates";
import type { ApiMoney } from "@/core/api/money";
import type { ClosingBalances } from "./balance-trend";
import {
  formatReportMonth,
  formatReportMonthShort,
  reportMonthOf,
} from "./report-month";
import type { MonthlyReport } from "./trend-series";
import { trendMonths } from "./trend-series";

export interface HalfYearColumn {
  /** YYYY-MM. */
  month: string;
  /** The month's header, such as "Nov". */
  label: string;
  /** "to 13th" for the current month, which runs to Today; null otherwise. */
  runsTo: string | null;
  /** Whether the month can be selected: it has started. */
  selectable: boolean;
  selected: boolean;
  /** Each figure, or null for "—": no records that month, or the month is after Today. */
  income: ApiMoney | null;
  netExpenses: ApiMoney | null;
  net: ApiMoney | null;
  /** The Total balance at the month's end (Today's for this month); null before any Wallet opened. */
  totalBalance: ApiMoney | null;
}

export interface HalfYearTable {
  /** The half-year's name, such as "July – December 2026". */
  heading: string;
  /** Six columns, oldest first. */
  columns: HalfYearColumn[];
  /** The month to select on stepping back a half-year; null at the calendar's first. */
  previous: string | null;
  /** The month to select on stepping forward; null on the current half-year. */
  next: string | null;
}

interface CreateHalfYearTableOptions {
  selectedMonth: string;
  today: CalendarDate;
  /** The window's monthly reports; a month without one shows "—". */
  reports: readonly MonthlyReport[];
  /** The window's closing balances; a month without them shows "—". */
  closingBalances: readonly ClosingBalances[];
}

/** The calendar half-year (Jan–Jun or Jul–Dec) holding `month`, oldest first. */
export function halfYearMonths(month: string): string[] {
  const half = Number(month.slice(5, 7)) <= 6 ? "06" : "12";
  return trendMonths(`${month.slice(0, 4)}-${half}`);
}

/** The calendar's first month: nothing comes before it. */
const FIRST_MONTH = "0001-01";
const ORDINALS = new Intl.PluralRules("en-US", { type: "ordinal" });
const ORDINAL_SUFFIXES: Record<Intl.LDMLPluralRule, string> = {
  zero: "th",
  one: "st",
  two: "nd",
  few: "rd",
  many: "th",
  other: "th",
};

/** "2026-12-13" → "13th". */
function ordinalDay(date: CalendarDate): string {
  const day = Number(date.slice(8, 10));
  return `${day}${ORDINAL_SUFFIXES[ORDINALS.select(day)]}`;
}

/** The month `by` months after `month` (YYYY-MM); `by` may be negative. */
function shiftMonth(month: string, by: number): string {
  const index =
    Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + by;
  return `${String(Math.floor(index / 12)).padStart(4, "0")}-${String((index % 12) + 1).padStart(2, "0")}`;
}

/** The desktop Reports table: six months side by side, one of them selected. */
export function createHalfYearTable({
  selectedMonth,
  today,
  reports,
  closingBalances,
}: Readonly<CreateHalfYearTableOptions>): HalfYearTable {
  const thisMonth = reportMonthOf(today);
  const months = halfYearMonths(selectedMonth);
  const [first, last] = [months[0], months[5]];
  const later = shiftMonth(selectedMonth, 6);
  // Into the current half-year, no further than the month Today is in.
  const [nextMonth] = [later, thisMonth].toSorted((a, b) => a.localeCompare(b));
  return {
    previous: first === FIRST_MONTH ? null : shiftMonth(selectedMonth, -6),
    next: first >= halfYearMonths(thisMonth)[0] ? null : nextMonth,
    heading: `${formatReportMonth(first).split(" ")[0]} – ${formatReportMonth(last)}`,
    columns: months.map((month) => {
      const started = month <= thisMonth;
      const report = reports.find((entry) => entry.month === month);
      const recorded = started && report && report.transactionCount > 0;
      const entries =
        closingBalances.find((entry) => entry.month === month)?.entries ?? [];
      return {
        month,
        label: formatReportMonthShort(month),
        runsTo: month === thisMonth ? `to ${ordinalDay(today)}` : null,
        selectable: started,
        selected: month === selectedMonth,
        income: recorded ? report.income : null,
        netExpenses: recorded ? report.netExpenses : null,
        net: recorded ? report.net : null,
        totalBalance: started ? (entries.at(-1)?.total ?? null) : null,
      };
    }),
  };
}
