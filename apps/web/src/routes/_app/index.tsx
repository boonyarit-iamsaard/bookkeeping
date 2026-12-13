import type { CalendarDate } from "@bookkeeping/domain/dates";
import { APP_TIME_ZONE, todayIn } from "@bookkeeping/domain/dates";
import type { QueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { AccountSheet } from "@/features/auth/components/account-sheet";
import { HomeErrorBoundary } from "@/features/home/components/home-error-boundary";
import { createHomeQueryPlan } from "@/features/home/home-queries";
import {
  HomeDesktop,
  HomeDesktopLoading,
} from "@/features/home/screens/home.desktop";
import {
  HomePhone,
  HomePhoneLoading,
} from "@/features/home/screens/home.phone";
import { reportMonthOf } from "@/features/reports/report-month";
import { historySearchSchema } from "@/features/transactions/history-schema";
import { isDesktopViewport, useIsDesktop } from "@/shared/hooks/use-is-desktop";

function HomeRoute() {
  const { initialToday } = Route.useLoaderData();
  const { created } = Route.useSearch();
  const { session } = Route.useRouteContext();
  return useIsDesktop() ? (
    <HomeDesktop initialToday={initialToday} savedId={created} />
  ) : (
    <HomePhone
      accountControl={<AccountSheet email={session.user.email} />}
      initialToday={initialToday}
      savedId={created}
    />
  );
}

function HomeLoading() {
  return useIsDesktop() ? <HomeDesktopLoading /> : <HomePhoneLoading />;
}

/** Desktop's band, calendar and Today's panel: this month against the Same point last month. */
function prefetchDesktop(queryClient: QueryClient, today: CalendarDate) {
  const plan = createHomeQueryPlan(today);
  const month = plan.monthComparison(reportMonthOf(today));
  return [
    ...plan.trend.map((query) =>
      queryClient.query({ ...query, staleTime: "static" }),
    ),
    queryClient.query({ ...plan.days, staleTime: "static" }),
    queryClient.query({ ...plan.dayTransactions(today), staleTime: "static" }),
    queryClient.query({ ...month.categorySpending, staleTime: "static" }),
    ...(month.samePoint
      ? [
          queryClient.query({ ...month.samePoint.report, staleTime: "static" }),
          queryClient.query({
            ...month.samePoint.categorySpending,
            staleTime: "static",
          }),
        ]
      : []),
  ];
}

export const Route = createFileRoute("/_app/")({
  head: () => ({ meta: [{ title: "Home" }] }),
  validateSearch: historySearchSchema.pick({ created: true }),
  loader: async ({ context }) => {
    const initialToday = todayIn({ timeZone: APP_TIME_ZONE });
    const plan = createHomeQueryPlan(initialToday);
    await Promise.all([
      context.queryClient.query({ ...plan.wallets, staleTime: "static" }),
      context.queryClient.query({ ...plan.daily, staleTime: "static" }),
      context.queryClient.query({ ...plan.monthly, staleTime: "static" }),
      context.queryClient.query({ ...plan.recent, staleTime: "static" }),
      context.queryClient.query({ ...plan.categories, staleTime: "static" }),
      ...(isDesktopViewport()
        ? prefetchDesktop(context.queryClient, initialToday)
        : []),
    ]);
    return { initialToday };
  },
  pendingComponent: HomeLoading,
  errorComponent: HomeErrorBoundary,
  component: HomeRoute,
});
