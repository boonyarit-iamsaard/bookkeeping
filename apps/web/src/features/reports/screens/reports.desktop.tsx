import type { CalendarDate } from "@bookkeeping/domain/dates";
import { isReportMonth } from "@bookkeeping/domain/dates";
import { useNavigate } from "@tanstack/react-router";
import { Suspense } from "react";
import { Page } from "@/core/shell/page";
import { TitleBar } from "@/core/shell/title-bar";
import { HalfYearTableCard } from "@/features/reports/components/half-year-table-card";
import { MonthExplained } from "@/features/reports/components/month-explained";
import { reportMonthOf } from "@/features/reports/report-month";
import type { ReportSearch } from "@/features/reports/report-schema";
import { Skeleton, TableCardSkeleton } from "@/shared/components/skeleton";
import { useToday } from "@/shared/hooks/use-today";

interface ReportsDesktopProps {
  search: Readonly<ReportSearch>;
  initialToday: CalendarDate;
}

// Content stops growing at 1440px, as on Home; below the table, 7 + 5 of twelve.
const REPORTS_STACK = "flex w-full max-w-360 flex-col gap-5";
const REPORTS_COLUMNS = "grid grid-cols-[minmax(0,7fr)_minmax(0,5fr)] gap-5";

function ReportsDesktopBlocks() {
  return (
    <div aria-hidden="true" className={REPORTS_STACK}>
      <Skeleton className="h-64 rounded-2xl" />
      <div className={REPORTS_COLUMNS}>
        <TableCardSkeleton rows={6} />
        <div className="flex flex-col gap-5">
          <TableCardSkeleton rows={3} />
          <TableCardSkeleton rows={3} />
        </div>
      </div>
    </div>
  );
}

/** The desktop Reports in neutral blocks, in the ready layout. */
export function ReportsDesktopLoading() {
  return (
    <Page layout="wide" loading>
      <TitleBar title="Reports" />
      <output className="text-muted-foreground text-sm">
        Loading your report…
      </output>
      <ReportsDesktopBlocks />
    </Page>
  );
}

/**
 * Reports explains a month: the half-year table compares months and selects
 * one in `?month=`, and the cards below explain it. `asOf` is the phone's.
 */
export function ReportsDesktop({
  search,
  initialToday,
}: Readonly<ReportsDesktopProps>) {
  const today = useToday(initialToday);
  const thisMonth = reportMonthOf(today);
  const month = search.month ?? thisMonth;
  const navigate = useNavigate({ from: "/reports" });

  function selectMonth(next: string) {
    void navigate({ search: (latest) => ({ ...latest, month: next }) });
  }

  if (!isReportMonth(month) || month > thisMonth) {
    return (
      <Page layout="wide">
        <TitleBar title="Reports" />
        <p role="alert" className="text-destructive text-sm">
          Choose a month up to this one.
        </p>
      </Page>
    );
  }
  return (
    <Suspense fallback={<ReportsDesktopLoading />}>
      <Page layout="wide">
        <TitleBar title="Reports" />
        <div className={REPORTS_STACK}>
          <HalfYearTableCard
            today={today}
            month={month}
            onSelectMonth={selectMonth}
          />
          <MonthExplained today={today} month={month} />
        </div>
      </Page>
    </Suspense>
  );
}
