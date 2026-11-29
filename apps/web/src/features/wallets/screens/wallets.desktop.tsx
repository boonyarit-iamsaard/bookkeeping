import { Link, useNavigate } from "@tanstack/react-router";
import type { components } from "@/core/api/openapi.gen";
import { Page } from "@/core/shell/page";
import { TitleBar } from "@/core/shell/title-bar";
import { NewWalletLink } from "@/features/wallets/components/new-wallet-link";
import { WalletDataTable } from "@/features/wallets/components/wallet-data-table";
import { WalletFilterPopover } from "@/features/wallets/components/wallet-filter-popover";
import { EmptyWallets } from "@/features/wallets/components/wallet-list";
import { WalletToolbarChips } from "@/features/wallets/components/wallet-toolbar-chips";
import { WalletFormDesktop } from "@/features/wallets/screens/wallet-form.desktop";
import type {
  WalletFilterValues,
  WalletsSearch,
} from "@/features/wallets/wallet-filters";
import {
  buildWalletsView,
  filterWallets,
} from "@/features/wallets/wallet-filters";
import { TableCard } from "@/shared/components/dashboard-card";
import { ErrorNotice } from "@/shared/components/error-notice";
import {
  EntryDialog,
  EntrySavedNotice,
  useEntryDialog,
} from "@/shared/components/form/entry-dialog";
import { TableCardSkeleton } from "@/shared/components/skeleton";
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

/** Single admin-style TableCard with URL-backed filters, column visibility, and balance footer; New wallet opens in a dialog. */
export function WalletsDesktop({
  collection,
  search,
}: Readonly<WalletsDesktopProps>) {
  const navigate = useNavigate();
  const newWallet = useEntryDialog();
  const view = buildWalletsView(search);
  const filteredWallets = filterWallets(collection.items, view);

  function openNewWallet() {
    newWallet.open();
  }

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
      <TitleBar
        title="Wallets"
        actions={<NewWalletLink variant="default" onOpen={openNewWallet} />}
      />
      {collection.items.length === 0 && !view.hasFilters ? (
        <div className="max-w-2xl">
          <EmptyWallets onCreateWallet={openNewWallet} />
        </div>
      ) : (
        <TableCard className="overflow-clip">
          <WalletDataTable
            wallets={filteredWallets}
            totalWalletCount={collection.items.length}
            balance={collection.balance}
            filtered={view.hasFilters}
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
      )}
      {newWallet.saved && (
        <EntrySavedNotice>
          <span className="font-semibold">Wallet created.</span> The list
          includes it.
        </EntrySavedNotice>
      )}
      <EntryDialog
        {...newWallet.dialog}
        title="New wallet"
        className="sm:max-w-2xl"
        loadError="This form could not load. Try again; nothing has been saved."
      >
        <WalletFormDesktop host={newWallet.host} />
      </EntryDialog>
    </Page>
  );
}

export function WalletsDesktopLoading() {
  return (
    <Page layout="wide" loading>
      <TitleBar title="Wallets" actions={<NewWalletLink variant="default" />} />
      <output className="sr-only">Loading your records…</output>
      <div aria-hidden="true" className="contents">
        <TableCardSkeleton />
      </div>
    </Page>
  );
}
