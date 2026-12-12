import { formatCalendarDate } from "@bookkeeping/domain/dates";
import { Link } from "@tanstack/react-router";
import { sortFn_basic, sortFn_text } from "@tanstack/react-table";
import type * as React from "react";
import { parseApiMoney } from "@/core/api/money";
import type { components } from "@/core/api/openapi.gen";
import { useOpenWalletManagementDrawer } from "@/features/wallets/components/wallet-drawer";
import {
  WalletHeldAsBadge,
  WalletTypeChip,
} from "@/features/wallets/components/wallet-type-icon";
import { matchingWalletsBalance } from "@/features/wallets/wallet-filters";
import {
  WALLET_TYPE_LABELS,
  walletHeldAsLabel,
  walletRowCountLabel,
} from "@/features/wallets/wallet-labels";
import { ClientDataTable } from "@/shared/components/client-data-table";
import type { DataTableColumn } from "@/shared/components/data-table";
import { dataTableColumns } from "@/shared/components/data-table";
import { Money } from "@/shared/components/money";
import { RowActionsMenu } from "@/shared/components/row-actions-menu";
import {
  DropdownMenuItem,
  DropdownMenuLinkItem,
} from "@/shared/components/ui/dropdown-menu";
import { tableRowLinkClass } from "@/shared/components/ui/table";
import { ARRIVAL_CLASS } from "@/shared/helpers/arrival";
import { cn } from "@/shared/helpers/cn";
import { openInPlace } from "@/shared/helpers/plain-click";

type WalletSummary = components["schemas"]["Wallet"];

const WALLET_PAGE_SIZES = [10, 25, 50] as const;
const DEFAULT_WALLET_PAGE_SIZE = 10;

interface WalletDataTableProps {
  wallets: readonly WalletSummary[];
  totalWalletCount: number;
  filtered: boolean;
  toolbarStart?: React.ReactNode;
  toolbarEnd?: React.ReactNode;
  empty?: React.ReactNode;
  /** The wallet just saved, highlighted on arrival. */
  savedId?: string;
}

const column = dataTableColumns<WalletSummary>();

const WALLET_COLUMNS: readonly DataTableColumn<WalletSummary>[] = [
  column.accessor("name", {
    id: "name",
    header: "Wallet",
    enableSorting: true,
    enableHiding: false,
    sortFn: sortFn_text,
    meta: { minWidth: 180 },
    cell: ({ row }) => {
      const archived = Boolean(row.original.archivedAt);
      const link = (
        <Link
          to="/wallets/$walletId"
          params={{ walletId: row.original.id }}
          title={row.original.name}
          className={cn(
            tableRowLinkClass,
            "font-semibold",
            archived ? "min-w-0 truncate" : "block truncate",
          )}
        >
          {row.original.name}
        </Link>
      );
      return archived ? (
        // Unpositioned flex wrapper keeps the stretched row link's ::after covering the row.
        <div className="flex min-w-0 items-center gap-2">
          {link}
          <span className="bg-muted text-muted-foreground -my-0.5 shrink-0 rounded-full px-2 py-0.5 text-xs font-normal">
            Archived
          </span>
        </div>
      ) : (
        link
      );
    },
  }),
  column.accessor((wallet) => WALLET_TYPE_LABELS[wallet.type], {
    id: "type",
    header: "Type",
    enableSorting: true,
    enableHiding: true,
    sortFn: sortFn_text,
    meta: { width: 144 },
    cell: ({ row }) => <WalletTypeChip type={row.original.type} />,
  }),
  column.accessor((wallet) => walletHeldAsLabel(wallet), {
    id: "heldAs",
    header: "Held as",
    enableSorting: true,
    enableHiding: true,
    sortFn: sortFn_text,
    meta: { width: 116 },
    cell: ({ row }) => <WalletHeldAsBadge savings={row.original.savings} />,
  }),
  column.accessor("openingDate", {
    id: "openingDate",
    header: "Opened",
    enableSorting: true,
    enableHiding: true,
    sortFn: sortFn_text,
    sortDescFirst: true,
    meta: { width: 116 },
    cell: ({ getValue }) => (
      <span className="text-muted-foreground whitespace-nowrap">
        {formatCalendarDate(getValue())}
      </span>
    ),
  }),
  column.accessor((wallet) => parseApiMoney(wallet.openingAmount), {
    id: "openingAmount",
    header: "Opening balance",
    enableSorting: true,
    enableHiding: true,
    sortFn: sortFn_basic,
    meta: {
      align: "end",
      hiddenByDefault: true,
      width: 164,
    },
    cell: ({ row }) => (
      <Money
        amount={row.original.openingAmount}
        className="font-medium whitespace-nowrap"
      />
    ),
  }),
  column.accessor((wallet) => parseApiMoney(wallet.balance), {
    id: "balance",
    header: "Balance",
    enableSorting: true,
    enableHiding: false,
    sortFn: sortFn_basic,
    meta: { align: "end", width: 136 },
    cell: ({ row }) => (
      <Money amount={row.original.balance} className="whitespace-nowrap" />
    ),
  }),
];

interface MatchingBalanceSummaryProps {
  amount: components["schemas"]["Money"];
}

function MatchingBalanceSummary({
  amount,
}: Readonly<MatchingBalanceSummaryProps>) {
  return (
    <dl className="flex items-baseline gap-2 text-sm">
      <dt className="text-muted-foreground">Matching balance</dt>
      <dd className="shrink-0">
        <Money amount={amount} className="font-semibold" />
      </dd>
    </dl>
  );
}

/** Sortable, client-paginated Wallets table with filter/column toolbar, sticky header, and footer. */
export function WalletDataTable({
  wallets,
  totalWalletCount,
  filtered,
  toolbarStart,
  toolbarEnd,
  empty,
  savedId,
}: Readonly<WalletDataTableProps>) {
  const openManage = useOpenWalletManagementDrawer();
  const matchingBalance = filtered ? matchingWalletsBalance(wallets) : null;
  const rowCountLabel = (pageSize: number) =>
    walletRowCountLabel({
      filtered,
      matchingCount: wallets.length,
      totalCount: totalWalletCount,
      pageSize,
    });

  return (
    <ClientDataTable
      label="Wallets"
      columns={WALLET_COLUMNS}
      rows={wallets}
      rowId={(wallet) => wallet.id}
      columnsStorageKey="bookkeeping.wallets-columns"
      stickyHeader
      pageSizes={WALLET_PAGE_SIZES}
      defaultPageSize={DEFAULT_WALLET_PAGE_SIZE}
      revealRowId={savedId}
      rowCountLabel={rowCountLabel}
      footerSummary={
        matchingBalance ? (
          <MatchingBalanceSummary amount={matchingBalance} />
        ) : undefined
      }
      toolbarStart={toolbarStart}
      toolbarEnd={toolbarEnd}
      empty={empty}
      renderRowActions={(wallet) => (
        <RowActionsMenu record={wallet.name}>
          <DropdownMenuItem
            render={
              <Link to="/wallets/$walletId" params={{ walletId: wallet.id }} />
            }
          >
            Open
          </DropdownMenuItem>
          <DropdownMenuLinkItem
            render={
              <Link
                to="/wallets/$walletId/manage"
                params={{ walletId: wallet.id }}
                onClick={openInPlace(
                  openManage
                    ? () =>
                        openManage({
                          walletId: wallet.id,
                          walletName: wallet.name,
                          fromWalletPage: false,
                        })
                    : null,
                )}
              />
            }
          >
            Manage
          </DropdownMenuLinkItem>
        </RowActionsMenu>
      )}
      rowProps={(wallet) => ({
        "data-wallet-row": true,
        "data-saved": wallet.id === savedId || undefined,
        className: cn(wallet.id === savedId && [ARRIVAL_CLASS, "bg-primary/7"]),
      })}
    />
  );
}
