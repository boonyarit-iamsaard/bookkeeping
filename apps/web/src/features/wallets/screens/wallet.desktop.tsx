import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMemo } from "react";
import type { components } from "@/core/api/openapi.gen";
import {
  categoryQueries,
  tagQueries,
  transactionQueries,
} from "@/core/api/queries";
import { Page } from "@/core/shell/page";
import { BackLink, TitleBar } from "@/core/shell/title-bar";
import { HistoryDataTable } from "@/features/transactions/components/history-data-table";
import { HistoryToolbarChips } from "@/features/transactions/components/history-toolbar-chips";
import { HistoryToolbarFilters } from "@/features/transactions/components/history-toolbar-filters";
import { PastLastPage } from "@/features/transactions/components/past-last-page";
import { transactionColumns } from "@/features/transactions/components/transaction-columns";
import { TransactionDeletedNotice } from "@/features/transactions/components/transaction-deleted-notice";
import { useDrawerSavedListHighlight } from "@/features/transactions/components/transaction-drawer";
import {
  FilterErrorNotice,
  NoMatchingTransactions,
} from "@/features/transactions/components/transaction-history";
import { TransactionRowActions } from "@/features/transactions/components/transaction-row-actions";
import { TransactionSavedElsewhereNotice } from "@/features/transactions/components/transaction-saved-elsewhere-notice";
import {
  changeHistoryTable,
  historyTableSettings,
  lastHistoryPage,
} from "@/features/transactions/history-pages";
import type {
  HistoryTableSettings,
  WalletHistorySearch,
} from "@/features/transactions/history-schema";
import {
  buildWalletHistoryView,
  walletHistoryReadSearch,
} from "@/features/transactions/history-view";
import { WalletHistory } from "@/features/wallets/components/wallet-history";
import { WalletManageLink } from "@/features/wallets/components/wallet-manage-link";
import { walletDetailSummaryItems } from "@/features/wallets/wallet-summary";
import { TableCard } from "@/shared/components/dashboard-card";
import { SavedNotice } from "@/shared/components/saved-notice";
import { Skeleton, TableCardSkeleton } from "@/shared/components/skeleton";
import {
  SummaryStrip,
  SummaryStripSkeleton,
} from "@/shared/components/summary-strip";
import { buttonVariants } from "@/shared/components/ui/button";

interface WalletDesktopProps {
  wallet: components["schemas"]["Wallet"];
  search: WalletHistorySearch;
}

/** The desktop wallet page in neutral blocks: title bar, summary strip, then a table. */
export function WalletDesktopLoading() {
  return (
    <Page layout="wide" loading>
      <output className="sr-only">Loading your records…</output>
      <div aria-hidden="true" className="contents">
        <div className="flex items-center justify-between gap-6">
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-10 w-28" />
        </div>
        <SummaryStripSkeleton />
        <TableCardSkeleton rows={5} />
      </div>
    </Page>
  );
}

/** From 1024px: TitleBar, 3-card SummaryStrip, and filterable transaction table. */
export function WalletDesktop({
  wallet,
  search,
}: Readonly<WalletDesktopProps>) {
  const navigate = useNavigate();
  const columns = useMemo(() => transactionColumns(wallet.id), [wallet.id]);
  const readSearch = walletHistoryReadSearch(search, { desktop: true });
  const view = buildWalletHistoryView(wallet.id, readSearch);
  const listQuery =
    view.state === "valid" ? transactionQueries.list(view.list) : null;
  const { data: page } = useQuery({
    ...(listQuery ?? transactionQueries.list()),
    enabled: listQuery !== null,
    throwOnError: true,
  });
  const { data: categoryCollection } = useSuspenseQuery(categoryQueries.list());
  const { data: tagCollection } = useSuspenseQuery(tagQueries.list());

  const pending = listQuery !== null && page === undefined;
  const transactions = listQuery && page ? page.items : [];
  const total = listQuery && page ? page.page.total : 0;
  const summary = listQuery && page ? page.summary : null;
  const filterErrors = view.state === "invalid" ? view.errors : [];
  const lastPage =
    view.state === "valid" ? lastHistoryPage(readSearch, total) : undefined;
  const savedId = useDrawerSavedListHighlight({
    rows: transactions,
    pending,
    pastLastPage: lastPage !== undefined,
    routeSavedId: readSearch.created,
  });
  if (pending) {
    return <WalletDesktopLoading />;
  }

  const unfilteredEmpty =
    total === 0 && !view.hasFilters && view.state === "valid";

  function show(change: HistoryTableSettings) {
    void navigate({
      to: "/wallets/$walletId",
      params: { walletId: wallet.id },
      search: changeHistoryTable(search, change),
    });
  }

  const empty =
    filterErrors.length > 0 ? (
      <FilterErrorNotice errors={filterErrors} />
    ) : (
      <NoMatchingTransactions
        clearLink={
          <Link
            to="/wallets/$walletId"
            params={{ walletId: wallet.id }}
            // Keep sort, order, and pageSize while clearing every filter.
            search={historyTableSettings(search)}
            className={buttonVariants({ variant: "secondary", size: "lg" })}
          >
            Clear filters
          </Link>
        }
      />
    );

  return (
    <Page layout="wide">
      <TitleBar
        title={wallet.name}
        back={<BackLink to="/wallets" aria-label="Back to Wallets" />}
        actions={
          <WalletManageLink walletId={wallet.id} walletName={wallet.name} />
        }
      />
      {search.deleted === 1 && <TransactionDeletedNotice />}
      {search.corrected === 1 && (
        <SavedNotice>Opening balance corrected.</SavedNotice>
      )}
      <TransactionSavedElsewhereNotice
        savedId={search.created}
        rows={transactions}
      />
      <SummaryStrip items={walletDetailSummaryItems(wallet, summary)} />
      {lastPage !== undefined ? (
        <PastLastPage
          page={search.page ?? 1}
          lastPage={lastPage}
          empty={total === 0}
        >
          <Link
            to="/wallets/$walletId"
            params={{ walletId: wallet.id }}
            search={changeHistoryTable(search, { page: lastPage })}
            className={buttonVariants({ variant: "secondary", size: "lg" })}
          >
            Go to page {lastPage}
          </Link>
        </PastLastPage>
      ) : (
        <WalletHistory empty={unfilteredEmpty}>
          {/* Clips the sticky header's side fill to the card's corners. */}
          <TableCard className="overflow-clip">
            <TransactionRowActions>
              {(renderRowActions) => (
                <HistoryDataTable
                  columns={columns}
                  columnsStorageKey="bookkeeping.wallet-transactions-columns"
                  search={readSearch}
                  transactions={transactions}
                  total={total}
                  onChange={show}
                  toolbarStart={
                    <HistoryToolbarChips
                      walletId={wallet.id}
                      categories={categoryCollection.items}
                      tags={tagCollection.items}
                      view={view}
                    />
                  }
                  toolbarEnd={
                    <HistoryToolbarFilters
                      walletId={wallet.id}
                      categories={categoryCollection.items}
                      tags={tagCollection.items}
                      values={view.values}
                    />
                  }
                  empty={empty}
                  renderRowActions={renderRowActions}
                  savedId={savedId}
                />
              )}
            </TransactionRowActions>
          </TableCard>
        </WalletHistory>
      )}
    </Page>
  );
}
