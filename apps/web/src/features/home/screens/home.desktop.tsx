import type { CalendarDate } from "@bookkeeping/domain/dates";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Suspense, startTransition, useState } from "react";
import { Page } from "@/core/shell/page";
import { TitleBar } from "@/core/shell/title-bar";
import type { HomeView } from "@/features/home/components/calendar-card";
import { CalendarCard } from "@/features/home/components/calendar-card";
import { CompactWalletList } from "@/features/home/components/compact-wallet-list";
import { Arrival } from "@/features/home/components/home-arrival";
import { HomeBand } from "@/features/home/components/home-band";
import { DayPanel, MonthPanel } from "@/features/home/components/period-panel";
import { useHomeReads } from "@/features/home/hooks/use-home-reads";
import { reportMonthOf } from "@/features/reports/report-month";
import {
  RECENT_TRANSACTION_COLUMNS,
  transactionRowProps,
} from "@/features/transactions/components/transaction-columns";
import { useDrawerSavedTransactionId } from "@/features/transactions/components/transaction-drawer";
import { DashboardCard } from "@/shared/components/dashboard-card";
import { CompactDataTable } from "@/shared/components/data-table";
import { sectionLinkClass } from "@/shared/components/list-section";
import { Skeleton, TableCardSkeleton } from "@/shared/components/skeleton";

interface HomeDesktopProps {
  initialToday: CalendarDate;
  savedId?: string;
}

// Content fills the 96rem wide column provided by Page layout="wide"; below the band, 7 + 5 of twelve.
const HOME_STACK = "flex w-full flex-col gap-5";
const HOME_COLUMNS = "grid grid-cols-[minmax(0,7fr)_minmax(0,5fr)] gap-5";
// A column's top card keeps its height; the bottom one grows, so both columns end level.
const COLUMN = "flex min-w-0 flex-col gap-5";
const GROWING = "flex flex-1 flex-col *:flex-1";

/**
 * Home as "B + trend": the Midnight band, then the calendar and Recent
 * transactions beside the chosen period's panel and the Wallets.
 */
export function HomeDesktop({
  initialToday,
  savedId,
}: Readonly<HomeDesktopProps>) {
  const { today, walletCollection, recent, arrive } =
    useHomeReads(initialToday);
  const effectiveSavedId = useDrawerSavedTransactionId() ?? savedId;
  const [view, setView] = useState<HomeView>("days");
  const [selectedDay, setSelectedDay] = useState(today);
  const [selectedMonth, setSelectedMonth] = useState(reportMonthOf(today));
  const activeWallets = walletCollection.items.filter(
    (wallet) => !wallet.archivedAt,
  );
  const archivedCount = walletCollection.items.length - activeWallets.length;
  return (
    <Page layout="wide">
      <TitleBar title="Home" />
      <div className={HOME_STACK}>
        <Arrival order={0} animate={arrive}>
          <HomeBand today={today} balance={walletCollection.balance} />
        </Arrival>
        <div className={HOME_COLUMNS}>
          <div className={COLUMN}>
            <Arrival order={1} animate={arrive}>
              <CalendarCard
                today={today}
                view={view}
                // A transition keeps the shown period until the chosen one loads.
                onViewChange={(next) => startTransition(() => setView(next))}
                selectedDay={selectedDay}
                onChooseDay={(date) =>
                  startTransition(() => setSelectedDay(date))
                }
                selectedMonth={selectedMonth}
                onChooseMonth={(month) =>
                  startTransition(() => setSelectedMonth(month))
                }
              />
            </Arrival>
            <div className={GROWING}>
              <Arrival order={3} animate={arrive}>
                <DashboardCard
                  headingId="recent-heading"
                  heading="Recent transactions"
                  action={
                    recent.length > 0 && (
                      <Link to="/transactions" className={sectionLinkClass}>
                        View all <span className="sr-only">transactions</span>
                        <ArrowRight
                          aria-hidden="true"
                          strokeWidth={2}
                          className="size-3.5"
                        />
                      </Link>
                    )
                  }
                >
                  {recent.length === 0 ? (
                    <p className="text-muted-foreground text-sm">
                      No transactions yet
                    </p>
                  ) : (
                    <CompactDataTable
                      label="Recent transactions"
                      columns={RECENT_TRANSACTION_COLUMNS}
                      rows={recent}
                      rowId={(transaction) => transaction.id}
                      rowProps={transactionRowProps(effectiveSavedId)}
                    />
                  )}
                </DashboardCard>
              </Arrival>
            </div>
          </div>
          <div className={COLUMN}>
            <Arrival order={2} animate={arrive}>
              <Suspense fallback={<TableCardSkeleton rows={4} />}>
                {view === "days" ? (
                  <DayPanel today={today} date={selectedDay} />
                ) : (
                  <MonthPanel today={today} month={selectedMonth} />
                )}
              </Suspense>
            </Arrival>
            <div className={GROWING}>
              <Arrival order={4} animate={arrive}>
                <CompactWalletList
                  wallets={activeWallets}
                  total={walletCollection.balance.total}
                  archivedCount={archivedCount}
                />
              </Arrival>
            </div>
          </div>
        </div>
      </div>
    </Page>
  );
}

/** The desktop Home in neutral blocks, in the ready layout. */
export function HomeDesktopLoading() {
  return (
    <Page layout="wide" loading>
      <TitleBar title="Home" />
      <output className="sr-only">Loading your records…</output>
      <div aria-hidden="true" className={HOME_STACK}>
        <Skeleton className="h-32 rounded-3xl" />
        <div className={HOME_COLUMNS}>
          <div className={COLUMN}>
            <TableCardSkeleton rows={6} />
            <TableCardSkeleton rows={5} />
          </div>
          <div className={COLUMN}>
            <TableCardSkeleton rows={5} />
            <TableCardSkeleton rows={3} />
          </div>
        </div>
      </div>
    </Page>
  );
}
