import { formatCalendarDate } from "@bookkeeping/domain/dates";
import { Link } from "@tanstack/react-router";
import { sortFn_basic, sortFn_text } from "@tanstack/react-table";
import type * as React from "react";
import { parseApiMoney } from "@/core/api/money";
import type { components } from "@/core/api/openapi.gen";
import { matchingWalletsBalance } from "@/features/wallets/wallet-filters";
import {
  WALLET_TYPE_LABELS,
  walletCountLabel,
  walletHeldAsLabel,
} from "@/features/wallets/wallet-labels";
import { ClientDataTable } from "@/shared/components/client-data-table";
import type { DataTableColumn } from "@/shared/components/data-table";
import { dataTableColumns } from "@/shared/components/data-table";
import { Money } from "@/shared/components/money";
import { RowActionsMenu } from "@/shared/components/row-actions-menu";
import { DropdownMenuItem } from "@/shared/components/ui/dropdown-menu";
import { tableRowLinkClass } from "@/shared/components/ui/table";
import { cn } from "@/shared/helpers/cn";

type WalletSummary = components["schemas"]["Wallet"];
type TotalBalanceSplit = components["schemas"]["TotalBalanceSplit"];

interface WalletDataTableProps {
  wallets: readonly WalletSummary[];
  totalWalletCount: number;
  balance: Readonly<TotalBalanceSplit>;
  filtered: boolean;
  toolbarStart?: React.ReactNode;
  toolbarEnd?: React.ReactNode;
  empty?: React.ReactNode;
}

const column = dataTableColumns<WalletSummary>();

const WALLET_COLUMNS: readonly DataTableColumn<WalletSummary>[] = [
  column.accessor("name", {
    id: "name",
    header: "Wallet",
    enableSorting: true,
    enableHiding: false,
    sortFn: sortFn_text,
    meta: { grow: true },
    cell: ({ row }) => (
      <span className="font-semibold">
        <Link
          to="/wallets/$walletId"
          params={{ walletId: row.original.id }}
          title={row.original.name}
          className={cn(tableRowLinkClass, "block truncate")}
        >
          {row.original.name}
        </Link>
        {/* A caption is text, not a link: the row is the link. */}
        {row.original.archivedAt && (
          <span className="text-muted-foreground block text-sm font-normal">
            Archived
          </span>
        )}
      </span>
    ),
  }),
  column.accessor((wallet) => WALLET_TYPE_LABELS[wallet.type], {
    id: "type",
    header: "Type",
    enableSorting: true,
    enableHiding: true,
    sortFn: sortFn_text,
    cell: ({ getValue }) => (
      <span className="whitespace-nowrap">{getValue()}</span>
    ),
  }),
  column.accessor((wallet) => walletHeldAsLabel(wallet), {
    id: "heldAs",
    header: "Held as",
    enableSorting: true,
    enableHiding: true,
    sortFn: sortFn_text,
    cell: ({ getValue }) => (
      <span className="whitespace-nowrap">{getValue()}</span>
    ),
  }),
  column.accessor("openingDate", {
    id: "openingDate",
    header: "Opened",
    enableSorting: true,
    enableHiding: true,
    sortFn: sortFn_text,
    sortDescFirst: true,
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
    meta: { align: "end", hiddenByDefault: true },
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
    meta: { align: "end" },
    cell: ({ row }) => (
      <Money amount={row.original.balance} className="whitespace-nowrap" />
    ),
  }),
];

function BalanceFigure({
  label,
  amount,
  emphasized = false,
}: Readonly<{
  label: string;
  amount: components["schemas"]["Money"];
  emphasized?: boolean;
}>) {
  return (
    <div className="flex items-baseline gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="shrink-0">
        <Money
          amount={amount}
          className={emphasized ? "font-semibold" : "font-medium"}
        />
      </dd>
    </div>
  );
}

function WalletTableFooterBar({
  wallets,
  totalWalletCount,
  balance,
  filtered,
}: Readonly<
  Pick<
    WalletDataTableProps,
    "wallets" | "totalWalletCount" | "balance" | "filtered"
  >
>) {
  const matchingBalance = filtered ? matchingWalletsBalance(wallets) : null;
  const countLabel = filtered
    ? `${wallets.length} of ${walletCountLabel(totalWalletCount)}`
    : walletCountLabel(balance.walletCount);

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t py-3 text-sm">
      <p className="text-muted-foreground tabular-nums">{countLabel}</p>
      <dl className="ml-auto flex flex-wrap items-baseline gap-x-6 gap-y-1">
        {filtered ? (
          matchingBalance && (
            <BalanceFigure
              label="Matching balance"
              amount={matchingBalance}
              emphasized
            />
          )
        ) : (
          <>
            {balance.savingsWalletCount > 0 && balance.spendable !== null && (
              <BalanceFigure label="Spendable" amount={balance.spendable} />
            )}
            {balance.savingsWalletCount > 0 && balance.setAside !== null && (
              <BalanceFigure label="Set aside" amount={balance.setAside} />
            )}
            {balance.total !== null && (
              <BalanceFigure
                label="Total balance"
                amount={balance.total}
                emphasized
              />
            )}
          </>
        )}
      </dl>
    </div>
  );
}

/** Sortable Wallets table with filter/column toolbar, sticky header, and footer bar. */
export function WalletDataTable({
  wallets,
  totalWalletCount,
  balance,
  filtered,
  toolbarStart,
  toolbarEnd,
  empty,
}: Readonly<WalletDataTableProps>) {
  return (
    <ClientDataTable
      label="Wallets"
      columns={WALLET_COLUMNS}
      rows={wallets}
      rowId={(wallet) => wallet.id}
      columnsStorageKey="bookkeeping.wallets-columns"
      stickyHeader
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
          <DropdownMenuItem
            render={
              <Link
                to="/wallets/$walletId/manage"
                params={{ walletId: wallet.id }}
              />
            }
          >
            Manage
          </DropdownMenuItem>
        </RowActionsMenu>
      )}
      rowProps={() => ({ "data-wallet-row": true })}
      footerBar={
        <WalletTableFooterBar
          wallets={wallets}
          totalWalletCount={totalWalletCount}
          balance={balance}
          filtered={filtered}
        />
      }
    />
  );
}
