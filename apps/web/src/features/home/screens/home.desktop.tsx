import type { CalendarDate } from "@bookkeeping/domain/dates";
import { useSuspenseQueries } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Page } from "@/core/shell/page";
import { TitleBar } from "@/core/shell/title-bar";
import { CashFlowCard } from "@/features/home/components/cash-flow-card";
import { CategoryComparisonCard } from "@/features/home/components/category-comparison-card";
import { Arrival } from "@/features/home/components/home-arrival";
import { MonthFigureTile } from "@/features/home/components/month-figure-tile";
import { createHomeQueryPlan } from "@/features/home/home-queries";
import { useHomeReads } from "@/features/home/hooks/use-home-reads";
import {
  RECENT_TRANSACTION_COLUMNS,
  transactionRowProps,
} from "@/features/transactions/components/transaction-columns";
import { useDrawerSavedTransactionId } from "@/features/transactions/components/transaction-drawer";
import { EmptyWallets } from "@/features/wallets/components/wallet-list";
import { WalletTable } from "@/features/wallets/components/wallet-table";
import { WalletsTotal } from "@/features/wallets/components/wallet-total";
import { DashboardCard } from "@/shared/components/dashboard-card";
import { DashboardRow } from "@/shared/components/dashboard-row";
import { CompactDataTable } from "@/shared/components/data-table";
import { sectionLinkClass } from "@/shared/components/list-section";
import {
  HeroSkeleton,
  Skeleton,
  TableCardSkeleton,
} from "@/shared/components/skeleton";
import { pluralize } from "@/shared/helpers/pluralize";

interface HomeDesktopProps {
  initialToday: CalendarDate;
  savedId?: string;
}

// The KPI strip: two by two in a narrow column, four across from 60rem of it (a container query, per ADR 0017).
// 60rem, not 64rem: at 1280px the sidebar and page padding leave the column 61rem, and four across must fit there.
const KPI_STRIP = "grid grid-cols-2 gap-5 *:h-full @[60rem]:grid-cols-4";
// Cash flow beside Spending by category, 7 + 5 of twelve.
const ANALYTICS_ROW = "grid-cols-[minmax(0,7fr)_minmax(0,5fr)] gap-5";
// The wallets beside the recent records, 5 + 7 of twelve.
const HOLDINGS_ROW = "grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-5";
// Rows stack 20px apart, as tight as the gutters between cards.
const HOME_STACK = "@container flex flex-col gap-5";

function LinkArrow() {
  return <ArrowRight aria-hidden="true" strokeWidth={2} className="size-3.5" />;
}

/**
 * Home as the Executive Cockpit: the hero and this month's figures as one
 * strip, the cash flow beside spending by category, then the wallets beside
 * the recent records. The cards in a row share one height.
 */
export function HomeDesktop({
  initialToday,
  savedId,
}: Readonly<HomeDesktopProps>) {
  const { today, walletCollection, monthly, recent, arrive } =
    useHomeReads(initialToday);
  const drawerSavedId = useDrawerSavedTransactionId();
  const effectiveSavedId = drawerSavedId ?? savedId;
  // The trend's six months end with this one, so the one before is last month.
  const previous = useSuspenseQueries({
    queries: createHomeQueryPlan(today).trend(),
  }).at(-2)?.data;
  if (walletCollection.items.length === 0) {
    return (
      <Page layout="wide">
        <TitleBar title="Home" />
        <div className="max-w-2xl">
          <EmptyWallets />
        </div>
      </Page>
    );
  }
  const activeWallets = walletCollection.items.filter(
    (wallet) => !wallet.archivedAt,
  );
  const archivedCount = walletCollection.items.length - activeWallets.length;
  return (
    <Page layout="wide">
      <TitleBar title="Home" />
      <div className={HOME_STACK}>
        <div className={KPI_STRIP}>
          <Arrival order={0} animate={arrive}>
            <WalletsTotal
              balance={walletCollection.balance}
              lead="spendable"
              compact
            />
          </Arrival>
          {/* The tiles sit in the strip's grid; the region names them this month's, the comparison last month. */}
          <section aria-labelledby="home-month-heading" className="contents">
            <h2 id="home-month-heading" className="sr-only">
              This month
            </h2>
            {(["income", "netExpenses", "net"] as const).map(
              (figure, index) => (
                <Arrival key={figure} order={index + 1} animate={arrive}>
                  <MonthFigureTile
                    figure={figure}
                    report={monthly}
                    previous={previous}
                  />
                </Arrival>
              ),
            )}
          </section>
        </div>
        <DashboardRow className={ANALYTICS_ROW}>
          <Arrival order={4} animate={arrive}>
            <CashFlowCard today={today} />
          </Arrival>
          <Arrival order={5} animate={arrive}>
            <CategoryComparisonCard today={today} />
          </Arrival>
        </DashboardRow>
        <DashboardRow className={HOLDINGS_ROW}>
          <Arrival order={6} animate={arrive}>
            <DashboardCard headingId="home-wallets-heading" heading="Wallets">
              <WalletTable
                wallets={activeWallets}
                total={walletCollection.balance.total}
              />
              {archivedCount > 0 && (
                <p className="text-muted-foreground mt-auto text-sm">
                  {pluralize(archivedCount, "archived wallet")} not shown
                </p>
              )}
            </DashboardCard>
          </Arrival>
          <Arrival order={7} animate={arrive}>
            <DashboardCard
              headingId="recent-heading"
              heading="Recent transactions"
              action={
                recent.length > 0 && (
                  <Link to="/transactions" className={sectionLinkClass}>
                    View all <span className="sr-only">transactions</span>
                    <LinkArrow />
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
        </DashboardRow>
      </div>
    </Page>
  );
}

/** A desktop month figure tile in neutral blocks. */
function TileSkeleton() {
  return (
    <div className="bg-card shadow-card flex flex-col rounded-2xl p-5">
      <Skeleton className="h-7 w-28" />
      <Skeleton className="mt-auto h-8 w-36" />
      <Skeleton className="mt-2 h-4 w-32" />
    </div>
  );
}

/** The desktop Home in neutral blocks, in the ready grid's rows. */
export function HomeDesktopLoading() {
  return (
    <Page layout="wide" loading>
      <TitleBar title="Home" />
      <output className="sr-only">Loading your records…</output>
      <div aria-hidden="true" className={HOME_STACK}>
        <div className={KPI_STRIP}>
          <HeroSkeleton compact />
          <TileSkeleton />
          <TileSkeleton />
          <TileSkeleton />
        </div>
        <DashboardRow className={ANALYTICS_ROW}>
          <TableCardSkeleton rows={5} />
          <TableCardSkeleton rows={5} />
        </DashboardRow>
        <DashboardRow className={HOLDINGS_ROW}>
          <TableCardSkeleton />
          <TableCardSkeleton />
        </DashboardRow>
      </div>
    </Page>
  );
}
