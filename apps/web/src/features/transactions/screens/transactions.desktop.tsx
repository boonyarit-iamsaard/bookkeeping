import { Link, useNavigate } from "@tanstack/react-router";
import { Page } from "@/core/shell/page";
import { TitleBar } from "@/core/shell/title-bar";
import { HistoryDataTable } from "@/features/transactions/components/history-data-table";
import { HistoryFilterPopover } from "@/features/transactions/components/history-filter-popover";
import { HistoryToolbarChips } from "@/features/transactions/components/history-toolbar-chips";
import { PastLastPage } from "@/features/transactions/components/past-last-page";
import { TRANSACTION_COLUMNS } from "@/features/transactions/components/transaction-columns";
import { TransactionDeletedNotice } from "@/features/transactions/components/transaction-deleted-notice";
import {
  useDrawerSavedTransactionId,
  useReportDrawerSavedVisible,
} from "@/features/transactions/components/transaction-drawer";
import {
  FilterErrorNotice,
  NoMatchingTransactions,
} from "@/features/transactions/components/transaction-history";
import { TransactionList } from "@/features/transactions/components/transaction-list";
import { TransactionRowActions } from "@/features/transactions/components/transaction-row-actions";
import { TransactionSavedElsewhereNotice } from "@/features/transactions/components/transaction-saved-elsewhere-notice";
import {
  changeHistoryTable,
  historyTableSettings,
  lastHistoryPage,
} from "@/features/transactions/history-pages";
import type {
  HistorySearch,
  HistoryTableSettings,
} from "@/features/transactions/history-schema";
import { historyReadSearch } from "@/features/transactions/history-view";
import { useHistoryReads } from "@/features/transactions/hooks/use-history-reads";
import { transactionSummaryItems } from "@/features/transactions/transaction-summary";
import { TableCard } from "@/shared/components/dashboard-card";
import { TableCardSkeleton } from "@/shared/components/skeleton";
import {
  SummaryStrip,
  SummaryStripSkeleton,
} from "@/shared/components/summary-strip";
import { buttonVariants } from "@/shared/components/ui/button";

interface TransactionsDesktopProps {
  search: HistorySearch;
}

/** The desktop list's loading shape: the title, summary strip, and a table. */
export function TransactionsDesktopLoading() {
  return (
    <Page layout="wide" loading>
      <TitleBar title="Transactions" />
      <output className="sr-only">Loading your records…</output>
      <div aria-hidden="true" className="contents">
        <SummaryStripSkeleton />
        <TableCardSkeleton rows={5} />
      </div>
    </Page>
  );
}

/** From 1024px: one data table that filters, sorts and pages on the server. */
export function TransactionsDesktop({
  search,
}: Readonly<TransactionsDesktopProps>) {
  const navigate = useNavigate();
  const readSearch = historyReadSearch(search, { desktop: true });
  const {
    view,
    pending,
    transactions,
    total,
    summary,
    filterErrors,
    ...collections
  } = useHistoryReads(readSearch);
  const lastPage =
    view.state === "valid" ? lastHistoryPage(readSearch, total) : undefined;
  const drawerSavedId = useDrawerSavedTransactionId();
  useReportDrawerSavedVisible(
    Boolean(
      drawerSavedId &&
        !pending &&
        lastPage === undefined &&
        transactions.some((tx) => tx.id === drawerSavedId),
    ),
  );
  const showSummaryStrip =
    view.state === "invalid" || view.hasFilters || total > 0;

  function show(change: HistoryTableSettings) {
    void navigate({
      to: "/transactions",
      search: changeHistoryTable(search, change),
    });
  }

  if (pending) {
    return <TransactionsDesktopLoading />;
  }

  // With no rows, the card keeps its toolbar and says why under it.
  const empty =
    filterErrors.length > 0 ? (
      <FilterErrorNotice errors={filterErrors} />
    ) : (
      <NoMatchingTransactions
        clearLink={
          <Link
            to="/transactions"
            // The table settings alone: every filter, the page and notices go.
            search={historyTableSettings(search)}
            className={buttonVariants({ variant: "secondary", size: "lg" })}
          >
            Clear filters
          </Link>
        }
      />
    );
  const historyTable = (
    // Clips the sticky header's side fill to the card's corners.
    <TableCard className="overflow-clip">
      <TransactionRowActions>
        {(renderRowActions) => (
          <HistoryDataTable
            columns={TRANSACTION_COLUMNS}
            columnsStorageKey="bookkeeping.transactions-columns"
            search={readSearch}
            transactions={transactions}
            total={total}
            onChange={show}
            toolbarStart={<HistoryToolbarChips {...collections} view={view} />}
            toolbarEnd={
              <HistoryFilterPopover {...collections} values={view.values} />
            }
            empty={empty}
            renderRowActions={renderRowActions}
            savedId={drawerSavedId ?? readSearch.created}
          />
        )}
      </TransactionRowActions>
    </TableCard>
  );

  // The table keeps its card once filters narrow it to nothing.
  const history =
    view.hasFilters || transactions.length > 0 ? (
      historyTable
    ) : (
      <TransactionList transactions={transactions} />
    );

  return (
    <Page layout="wide">
      <TitleBar title="Transactions" />
      {search.deleted === 1 && <TransactionDeletedNotice />}
      <TransactionSavedElsewhereNotice
        savedId={search.created}
        rows={transactions}
      />
      {showSummaryStrip && (
        <SummaryStrip items={transactionSummaryItems(summary, total)} />
      )}
      {lastPage !== undefined ? (
        <PastLastPage
          page={search.page ?? 1}
          lastPage={lastPage}
          empty={total === 0}
        >
          <Link
            to="/transactions"
            search={changeHistoryTable(search, { page: lastPage })}
            className={buttonVariants({ variant: "secondary", size: "lg" })}
          >
            Go to page {lastPage}
          </Link>
        </PastLastPage>
      ) : (
        history
      )}
    </Page>
  );
}
