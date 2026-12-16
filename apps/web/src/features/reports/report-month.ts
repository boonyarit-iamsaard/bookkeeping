import type { CalendarDate } from "@bookkeeping/domain/dates";

/** The month the report counts a Bangkok calendar date in, as YYYY-MM. */
export function reportMonthOf(date: CalendarDate): string {
  return date.slice(0, 7);
}

/** The day a month's balances are read at: its last, or Today while it runs. */
export function balanceDateOf(
  month: string,
  today: CalendarDate,
): CalendarDate {
  if (month === reportMonthOf(today)) {
    return today;
  }
  const [year, monthNumber] = month.split("-").map(Number);
  // Day 0 of the following month is the last day of `month`.
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return `${month}-${String(lastDay).padStart(2, "0")}`;
}

function formatMonth(
  month: string,
  options: Readonly<Intl.DateTimeFormatOptions>,
): string {
  return new Intl.DateTimeFormat("en-US", {
    ...options,
    timeZone: "UTC",
  }).format(new Date(`${month}-01T00:00:00Z`));
}

/** A report month as its heading names it, such as "September 2026". */
export function formatReportMonth(month: string): string {
  return formatMonth(month, { month: "long", year: "numeric" });
}

/** A report month as a chart axis names it, such as "Sep". */
export function formatReportMonthShort(month: string): string {
  return formatMonth(month, { month: "short" });
}
