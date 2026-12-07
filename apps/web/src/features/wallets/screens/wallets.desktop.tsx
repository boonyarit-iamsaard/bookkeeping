import { Link, useNavigate } from "@tanstack/react-router";
import { useMemo } from "react";
import type { components } from "@/core/api/openapi.gen";
import { Page } from "@/core/shell/page";
import { TitleBar } from "@/core/shell/title-bar";
import { WalletDataTable } from "@/features/wallets/components/wallet-data-table";
import {
  useDrawerSavedWalletHighlight,
  useOpenNewWalletDrawer,
} from "@/features/wallets/components/wallet-drawer";
import { WalletFilterPopover } from "@/features/wallets/components/wallet-filter-popover";
import { EmptyWallets } from "@/features/wallets/components/wallet-list";
import { WalletToolbarChips } from "@/features/wallets/components/wallet-toolbar-chips";
import type {
  WalletFilterValues,
  WalletsSearch,
} from "@/features/wallets/wallet-filters";
import {
  buildWalletsView,
  filterWallets,
} from "@/features/wallets/wallet-filters";
import { walletSummaryItems } from "@/features/wallets/wallet-summary";
import { TableCard } from "@/shared/components/dashboard-card";
import { ErrorNotice } from "@/shared/components/error-notice";
import { TableCardSkeleton } from "@/shared/components/skeleton";
import {
  SummaryStrip,
  SummaryStripSkeleton,
} from "@/shared/components/summary-strip";
import { buttonVariants } from "@/shared/components/ui/button";

interface WalletsDesktopProps {
  collection: components["schemas"]["WalletCollection"];
  search: WalletsSearch;
}

function InvalidWalletsFilter({
  errors,
}: Readonly<{ errors: readonly string[] }>) {
  return (
    <div className="flex flex-col items-start gap-4">
      <ErrorNotice>
        {errors.map((error) => (
          <p key={error}>{error}</p>
        ))}
      </ErrorNotice>
      <Link
        to="/wallets"
        search={{}}
        className={buttonVariants({ variant: "secondary", size: "lg" })}
      >
        Clear filters
      </Link>
    </div>
  );
}

function NoMatchingWallets() {
  return (
    <section
      aria-labelledby="no-matching-wallets-heading"
      className="flex flex-col items-start gap-4"
    >
      <div className="flex flex-col gap-1.5">
        <h2
          id="no-matching-wallets-heading"
          className="text-lg font-bold tracking-tight"
        >
          No matching wallets
        </h2>
        <p className="text-muted-foreground max-w-prose text-sm leading-normal">
          Try different filter choices, or clear the filters to see all your
          wallets.
        </p>
      </div>
      <Link
        to="/wallets"
        search={{}}
        className={buttonVariants({ variant: "secondary", size: "lg" })}
      >
        Clear filters
      </Link>
    </section>
  );
}

/** Single admin-style TableCard with URL-backed filters, column visibility, and balance footer; New wallet opens in the right-hand drawer. */
export function WalletsDesktop({
  collection,
  search,
}: Readonly<WalletsDesktopProps>) {
  const navigate = useNavigate();
  const openNewWallet = useOpenNewWalletDrawer();
  const view = buildWalletsView(search);
  // Stable rows keep the table's page across re-renders.
  const filteredWallets = useMemo(
    () => filterWallets(collection.items, buildWalletsView(search)),
    [collection.items, search],
  );
  const savedId = useDrawerSavedWalletHighlight(filteredWallets);

  function showFilters(next: WalletFilterValues) {
    void navigate({
      to: "/wallets",
      search: next,
    });
  }

  const emptyNotice =
    view.state === "invalid" ? (
      <InvalidWalletsFilter errors={view.errors} />
    ) : (
      <NoMatchingWallets />
    );

  return (
    <Page layout="wide">
      <TitleBar title="Wallets" />
      {collection.items.length === 0 && !view.hasFilters ? (
        <div className="max-w-2xl">
          <EmptyWallets onCreateWallet={openNewWallet} />
        </div>
      ) : (
        <>
          <SummaryStrip items={walletSummaryItems(collection.balance)} />
          <TableCard className="overflow-clip">
            <WalletDataTable
              wallets={filteredWallets}
              totalWalletCount={collection.items.length}
              filtered={view.hasFilters}
              savedId={savedId}
              toolbarStart={
                <WalletToolbarChips view={view} onChange={showFilters} />
              }
              toolbarEnd={
                <WalletFilterPopover
                  values={view.values}
                  onChange={showFilters}
                />
              }
              empty={emptyNotice}
            />
          </TableCard>
        </>
      )}
    </Page>
  );
}

export function WalletsDesktopLoading() {
  return (
    <Page layout="wide" loading>
      <TitleBar title="Wallets" />
      <output className="sr-only">Loading your records…</output>
      <div aria-hidden="true" className="contents">
        <SummaryStripSkeleton />
        <TableCardSkeleton />
      </div>
    </Page>
  );
}
