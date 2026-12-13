import type { CalendarDate } from "@bookkeeping/domain/dates";
import { useSuspenseQueries, useSuspenseQuery } from "@tanstack/react-query";
import type { ApiMoney } from "@/core/api/money";
import type { CategorySpending } from "@/features/reports/category-breakdown";
import { createMonthComparisonQueries } from "@/features/reports/month-comparison-queries";
import { formatReportMonthShort } from "@/features/reports/report-month";
import { formatComparisonRange } from "@/features/reports/same-point-last-month";

interface ComparedFigures {
  income: ApiMoney;
  grossExpenses: ApiMoney;
  refunds: ApiMoney;
  netExpenses: ApiMoney;
  net: ApiMoney;
  transactionCount: number;
}

export interface MonthComparisonPeriod {
  report: ComparedFigures;
  categorySpending: Pick<CategorySpending, "netExpenses" | "parents">;
  /** The period's name, such as "1–13 Nov" or "Sep". */
  label: string;
}

/**
 * A month's report and Category spending with what they are compared with
 * (ADR 0023). `previous` is null when the comparison period has no records,
 * so the comparison is hidden rather than shown against nothing.
 */
export function useMonthComparison(today: CalendarDate, month: string) {
  const plan = createMonthComparisonQueries(today, month);
  const { data: report } = useSuspenseQuery(plan.report);
  const { data: categorySpending } = useSuspenseQuery(plan.categorySpending);
  // A list of one or none per read, empty when its comparison does not apply.
  const [samePointReport] = useSuspenseQueries({
    queries: [plan.samePoint?.report].filter((query) => query !== undefined),
  });
  const [samePointSpending] = useSuspenseQueries({
    queries: [plan.samePoint?.categorySpending].filter(
      (query) => query !== undefined,
    ),
  });
  const [previousReport] = useSuspenseQueries({
    queries: [plan.previousMonth?.report].filter(
      (query) => query !== undefined,
    ),
  });
  const [previousSpending] = useSuspenseQueries({
    queries: [plan.previousMonth?.categorySpending].filter(
      (query) => query !== undefined,
    ),
  });
  let previous: MonthComparisonPeriod | null = null;
  if (plan.samePoint && samePointReport && samePointSpending) {
    previous = {
      report: samePointReport.data,
      categorySpending: samePointSpending.data,
      label: formatComparisonRange(plan.samePoint.range),
    };
  } else if (previousReport && previousSpending) {
    previous = {
      report: previousReport.data,
      categorySpending: previousSpending.data,
      label: formatReportMonthShort(previousReport.data.month),
    };
  }
  return {
    report,
    categorySpending,
    previous:
      previous && previous.report.transactionCount > 0 ? previous : null,
  };
}
