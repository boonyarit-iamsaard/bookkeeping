import type { CalendarDate } from "@bookkeeping/domain/dates";
import { isReportMonth } from "@bookkeeping/domain/dates";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Suspense, useState } from "react";
import { reportQueries, walletQueries } from "@/core/api/queries";
import { Page } from "@/core/shell/page";
import { TitleBar } from "@/core/shell/title-bar";
import { createBalanceTrend } from "@/features/reports/balance-trend";
import { BalanceOverTime } from "@/features/reports/components/balance-over-time";
import { HalfYearTableCard } from "@/features/reports/components/half-year-table-card";
import { MonthExplained } from "@/features/reports/components/month-explained";
import { ReportMonthField } from "@/features/reports/components/report-pickers";
import { BalanceTrendSkeleton } from "@/features/reports/components/reports-loading";
import {
  balanceDateOf,
  formatReportMonth,
  reportMonthOf,
} from "@/features/reports/report-month";
import type { ReportSearch } from "@/features/reports/report-schema";
import { comparisonStandIn, totalsOnly } from "@/features/reports/report-view";
import { DashboardCard } from "@/shared/components/dashboard-card";
import { ErrorNotice } from "@/shared/components/error-notice";
import { Skeleton, TableCardSkeleton } from "@/shared/components/skeleton";
import { Button, buttonVariants } from "@/shared/components/ui/button";
import { useToday } from "@/shared/hooks/use-today";

interface ReportsDesktopProps {
  search: Readonly<ReportSearch>;
  initialToday: CalendarDate;
}

// Content fills the 96rem wide column provided by Page layout="wide"; below the table, 7 + 5 of twelve.
const REPORTS_STACK = "flex w-full flex-col gap-5";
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
      <BalanceTrendSkeleton />
    </div>
  );
}

/** The desktop Reports in neutral blocks, in the ready layout. */
export function ReportsDesktopLoading() {
  return (
    <Page layout="wide" loading>
      <TitleBar
        title="Reports"
        actions={
          <div aria-hidden="true">
            <Skeleton className="h-10 w-44" />
          </div>
        }
      />
      <output className="sr-only">Loading your report…</output>
      <ReportsDesktopBlocks />
    </Page>
  );
}

interface MonthBalanceTrendCardProps {
  today: CalendarDate;
  month: string;
}

/**
 * Full-width Row 3 balance trend for desktop Reports, with Compare a wallet.
 * `comparedQuery` uses `useQuery` with `totalsOnly` placeholder data so switching
 * the compared wallet keeps the total line steady without re-suspending Row 3.
 */
function MonthBalanceTrendCard({
  today,
  month,
}: Readonly<MonthBalanceTrendCardProps>) {
  const [comparedWalletId, setComparedWalletId] = useState<string>();
  const { data: baseClosingBalances } = useSuspenseQuery(
    reportQueries.closingBalances(month),
  );
  const { data: wallets } = useSuspenseQuery(walletQueries.list());
  const comparedQuery = useQuery({
    ...reportQueries.closingBalances(month, comparedWalletId),
    enabled: comparedWalletId !== undefined,
    throwOnError: true,
    placeholderData: (previous) =>
      comparisonStandIn({
        previous,
        month,
        uncompared: baseClosingBalances,
      }),
  });
  let closingBalances = baseClosingBalances;
  if (comparedWalletId !== undefined) {
    closingBalances =
      comparedQuery.data !== undefined && !comparedQuery.isPlaceholderData
        ? comparedQuery.data
        : totalsOnly(comparedQuery.data ?? baseClosingBalances);
  }
  const balanceDate = balanceDateOf(month, today);
  const trend = createBalanceTrend(closingBalances, balanceDate);

  return (
    <DashboardCard
      headingId="balance-trend-heading"
      heading="Balance over time"
    >
      <BalanceOverTime
        trend={trend}
        reportMonth={month}
        balanceDate={balanceDate}
        month={formatReportMonth(month)}
        wallets={wallets.items}
        comparedWalletId={comparedWalletId}
        onCompareWallet={setComparedWalletId}
      />
    </DashboardCard>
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
        <TitleBar
          title="Reports"
          actions={
            <ReportMonthField
              thisMonth={thisMonth}
              value={month}
              invalid
              onChange={selectMonth}
            />
          }
        />
        <div className="bg-card shadow-card flex flex-col items-start gap-4 rounded-2xl p-6">
          <ErrorNotice>Choose a month up to this one.</ErrorNotice>
          <Link
            to="/reports"
            className={buttonVariants({ variant: "secondary", size: "lg" })}
          >
            Go to this month
          </Link>
        </div>
      </Page>
    );
  }
  return (
    <Suspense fallback={<ReportsDesktopLoading />}>
      <Page layout="wide">
        <TitleBar
          title="Reports"
          actions={
            <>
              {month !== thisMonth && (
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  onClick={() => selectMonth(thisMonth)}
                >
                  This month
                </Button>
              )}
              <ReportMonthField
                thisMonth={thisMonth}
                value={month}
                invalid={false}
                onChange={selectMonth}
              />
            </>
          }
        />
        <div className={REPORTS_STACK}>
          <HalfYearTableCard
            today={today}
            month={month}
            onSelectMonth={selectMonth}
          />
          <MonthExplained today={today} month={month} />
          <MonthBalanceTrendCard today={today} month={month} />
        </div>
      </Page>
    </Suspense>
  );
}
