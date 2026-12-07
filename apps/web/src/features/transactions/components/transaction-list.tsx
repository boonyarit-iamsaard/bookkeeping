import { formatCalendarDate } from "@bookkeeping/domain/dates";
import { Link, useLocation } from "@tanstack/react-router";
import { ArrowRightLeft, Plus, ReceiptText } from "lucide-react";
import type { components } from "@/core/api/openapi.gen";
import { categoryLabel } from "@/features/categories/category-search";
import {
  CategoryIcon,
  CategoryTile,
} from "@/features/categories/components/category-icon";
import { useCategoryColors } from "@/features/categories/hooks/use-category-colors";
import { TagChipList } from "@/features/tags/components/tag-chip";
import { captureSearchForLocation } from "@/features/transactions/capture-origin";
import { useOpenNewTransactionDrawer } from "@/features/transactions/components/transaction-drawer";
import {
  isOutflow,
  TRANSACTION_TYPE_LABELS,
} from "@/features/transactions/transaction-labels";
import { EmptyState } from "@/shared/components/empty-state";
import { listCardClass } from "@/shared/components/list-section";
import { Money } from "@/shared/components/money";
import { buttonVariants } from "@/shared/components/ui/button";
import { ARRIVAL_CLASS } from "@/shared/helpers/arrival";
import { cn } from "@/shared/helpers/cn";
import { openInPlace } from "@/shared/helpers/plain-click";

type ApiTransaction = components["schemas"]["Transaction"];
type ApiTransactionWallet = components["schemas"]["TransactionWallet"];

interface TransactionListProps {
  transactions: readonly ApiTransaction[];
  /** The transaction just saved, if any; it alone arrives with a fade. */
  savedId?: string;
  /** The wallet whose page lists these rows; they leave its name out. */
  pageWalletId?: string;
}

function walletName(wallet: ApiTransactionWallet) {
  return wallet.archived ? `${wallet.name} (Archived)` : wallet.name;
}

interface TransferWalletsOptions {
  source: ApiTransactionWallet;
  destination: ApiTransactionWallet;
  pageWalletId: string | undefined;
}

/** A transfer's wallets, naming only the other side on either wallet's page. */
export function transferWallets({
  source,
  destination,
  pageWalletId,
}: Readonly<TransferWalletsOptions>) {
  if (source.id === pageWalletId) {
    return `To ${walletName(destination)}`;
  }
  if (destination.id === pageWalletId) {
    return `From ${walletName(source)}`;
  }
  return `${walletName(source)} → ${walletName(destination)}`;
}

/** Its capture link returns to the screen it sits on, as the top bar's does. */
function EmptyTransactions() {
  const { pathname, searchStr } = useLocation();
  const openNewTransaction = useOpenNewTransactionDrawer();
  const captureSearch = captureSearchForLocation({ pathname, searchStr });
  const walletSearch = captureSearch.wallet
    ? { wallet: captureSearch.wallet }
    : undefined;
  const linkSearch = openNewTransaction ? walletSearch : captureSearch;
  return (
    <EmptyState
      icon={ReceiptText}
      headingId="empty-transactions-heading"
      title="Nothing recorded yet"
      description="Record income and expenses as they happen. Each one moves the balance of the wallet it belongs to."
      action={
        <Link
          to="/transactions/new"
          search={linkSearch}
          onClick={openInPlace(
            openNewTransaction
              ? () =>
                  openNewTransaction({
                    requestedWalletId: captureSearch.wallet,
                  })
              : null,
          )}
          className={buttonVariants({ size: "lg" })}
        >
          <Plus data-icon="inline-start" />
          Record a transaction
        </Link>
      }
    />
  );
}

export function TransactionList({
  transactions,
  savedId,
  pageWalletId,
}: Readonly<TransactionListProps>) {
  const colorOf = useCategoryColors();
  if (transactions.length === 0) {
    return <EmptyTransactions />;
  }

  return (
    <ul className={listCardClass} aria-label="Transactions">
      {transactions.map((transaction) => {
        const color = transaction.category
          ? colorOf(transaction.category.id)
          : "neutral";
        return (
          <li
            key={transaction.id}
            data-transaction-row
            data-saved={transaction.id === savedId || undefined}
            data-hue={color}
            className={cn(
              transaction.id === savedId && [
                ARRIVAL_CLASS,
                "bg-[color-mix(in_oklch,var(--hue)_7%,var(--card))]",
              ],
            )}
          >
            <Link
              to="/transactions/$transactionId"
              params={{ transactionId: transaction.id }}
              className="group/row hover:bg-accent/70 focus-visible:ring-ring/45 active:bg-accent flex min-h-16 items-center gap-3.5 px-4 py-3 transition-colors duration-150 outline-none focus-visible:ring-[3px] focus-visible:ring-inset motion-reduce:transition-none"
            >
              <CategoryTile color={color}>
                {transaction.category ? (
                  <CategoryIcon iconId={transaction.category.iconId} />
                ) : (
                  <ArrowRightLeft aria-hidden="true" strokeWidth={1.75} />
                )}
              </CategoryTile>
              {/*
              Source order is title, details, figure, so the link reads as it
              always has. The figure sits beside the title, which wraps rather
              than clamps, and the details run the full width beneath.
            */}
              <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] gap-x-3">
                <p className="leading-snug font-semibold wrap-break-word">
                  {TRANSACTION_TYPE_LABELS[transaction.type]}
                  {transaction.category ? " · " : ""}
                  {transaction.category
                    ? categoryLabel(transaction.category)
                    : ""}
                </p>
                <div className="col-span-2 row-start-2 mt-0.5 min-w-0">
                  {transaction.destinationWallet && (
                    <p className="text-muted-foreground text-sm wrap-break-word">
                      {transferWallets({
                        source: transaction.wallet,
                        destination: transaction.destinationWallet,
                        pageWalletId,
                      })}
                    </p>
                  )}
                  {/* The date keeps its width; only the wallet gives way. */}
                  <p className="text-muted-foreground flex text-sm">
                    <span className="shrink-0">
                      {formatCalendarDate(transaction.transactionDate)}
                    </span>
                    {!transaction.destinationWallet &&
                      transaction.wallet.id !== pageWalletId && (
                        <span className="min-w-0 truncate">
                          &nbsp;· {walletName(transaction.wallet)}
                        </span>
                      )}
                  </p>
                  {transaction.note && (
                    <p className="text-muted-foreground line-clamp-2 text-sm wrap-break-word">
                      {transaction.note}
                    </p>
                  )}
                  <TagChipList tags={transaction.tags} className="mt-1.5" />
                </div>
                <Money
                  amount={transaction.amount}
                  outflow={isOutflow(transaction.type)}
                  className="col-start-2 row-start-1 self-start text-base leading-snug"
                />
              </div>
            </Link>
            {transaction.refundOf && (
              <Link
                to="/transactions/$transactionId"
                params={{ transactionId: transaction.refundOf.id }}
                className="text-link focus-visible:outline-ring mb-3 ml-18.5 inline-flex min-h-11 items-center rounded-sm text-sm font-semibold underline underline-offset-4 focus-visible:outline-2"
              >
                View original expense
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
