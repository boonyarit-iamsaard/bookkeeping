import type { TransactionType } from "@bookkeeping/domain/transactions";
import { Link } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import {
  ArrowDownLeft,
  ArrowRightLeft,
  ArrowUpRight,
  Undo2,
} from "lucide-react";
import type { components } from "@/core/api/openapi.gen";
import { categoryLabel } from "@/features/categories/category-search";
import { useOpenCorrectionDrawer } from "@/features/transactions/components/transaction-drawer";
import { useRowOrigin } from "@/features/transactions/hooks/use-entry-origin";
import { TRANSACTION_TYPE_LABELS } from "@/features/transactions/transaction-labels";
import { tableRowLinkClass } from "@/shared/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/shared/components/ui/tooltip";
import { cn } from "@/shared/helpers/cn";
import { isPlainClick } from "@/shared/helpers/plain-click";

type ApiTransaction = components["schemas"]["Transaction"];
type ApiTransactionWallet = components["schemas"]["TransactionWallet"];

/** Home's income and expense arrows, the phone list's transfer. */
const TYPE_ICONS: Record<TransactionType, LucideIcon> = {
  income: ArrowDownLeft,
  expense: ArrowUpRight,
  transfer: ArrowRightLeft,
  refund: Undo2,
};

/**
 * A row's type as a muted icon, named by its tooltip and to assistive
 * technology. It sits above the row's stretched link and overhangs its line,
 * so it never heightens the row.
 */
export function TransactionTypeIcon({
  type,
}: Readonly<{ type: TransactionType }>) {
  const Icon = TYPE_ICONS[type];
  const label = TRANSACTION_TYPE_LABELS[type];
  return (
    <Tooltip>
      <TooltipTrigger
        aria-label={label}
        className="text-muted-foreground focus-visible:ring-ring/45 relative z-1 -my-1 flex size-6 items-center justify-center rounded-md outline-none focus-visible:ring-[3px]"
      >
        <Icon aria-hidden="true" strokeWidth={1.75} className="size-4" />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export function walletName(wallet: ApiTransactionWallet) {
  return wallet.archived ? `${wallet.name} (Archived)` : wallet.name;
}

interface TransactionCategoryCellProps {
  transaction: Readonly<ApiTransaction>;
  /** A transfer's wallets, as `transferWallets` names them; null otherwise. */
  transfer: string | null;
  /** Names the transfer's wallets inline beside Transfer, where no Wallet column does. */
  showTransfer: boolean;
}

function categoryLinkContent(
  transaction: Readonly<ApiTransaction>,
  inlineTransfer: string | null,
) {
  const { category } = transaction;
  if (category?.parentName) {
    return (
      <>
        <span className="text-muted-foreground font-normal">
          {category.parentName}
        </span>
        <span className="text-muted-foreground px-1 font-normal">›</span>
        <span>{category.name}</span>
      </>
    );
  }
  if (inlineTransfer) {
    return (
      <>
        <span className="text-muted-foreground font-normal">
          {TRANSACTION_TYPE_LABELS[transaction.type]}
        </span>
        <span className="text-muted-foreground px-1.5 font-normal">·</span>
        <span>{inlineTransfer}</span>
      </>
    );
  }
  return category?.name ?? TRANSACTION_TYPE_LABELS[transaction.type];
}

/** The row's link: the category, or the type for a transfer, with its caption. */
export function TransactionCategoryCell({
  transaction,
  transfer,
  showTransfer,
}: Readonly<TransactionCategoryCellProps>) {
  const category = transaction.category;
  const path = category && categoryLabel(category);
  const inlineTransfer = showTransfer ? transfer : null;
  const transferLabel = inlineTransfer
    ? `${TRANSACTION_TYPE_LABELS[transaction.type]} · ${inlineTransfer}`
    : undefined;
  const hasRefundBadge = transaction.type === "refund" && Boolean(category);
  const origin = useRowOrigin();
  const openCorrection = useOpenCorrectionDrawer();
  const link = (
    // Desktop opens Correction in the right-hand drawer (ADR 0021);
    // modified clicks keep opening the direct-URL Correction page in a new tab.
    <Link
      to="/transactions/$transactionId/edit"
      params={{ transactionId: transaction.id }}
      search={{ origin }}
      onClick={(event) => {
        if (openCorrection && isPlainClick(event)) {
          event.preventDefault();
          openCorrection({
            transactionId: transaction.id,
            transactionType: transaction.type,
          });
        }
      }}
      // The full path or transfer label names the link. No title: it showed over the whole row.
      aria-label={path || transferLabel}
      // One line in the width its column gives it; the link is unpositioned,
      // so its stretched ::after is not clipped.
      className={cn(
        hasRefundBadge ? "min-w-0 truncate" : "block truncate",
        tableRowLinkClass,
      )}
    >
      {categoryLinkContent(transaction, inlineTransfer)}
    </Link>
  );
  return hasRefundBadge ? (
    // Unpositioned flex wrapper keeps the stretched row link's ::after covering the row.
    <div className="flex min-w-0 items-center gap-2">
      {link}
      <span className="bg-muted text-muted-foreground -my-0.5 shrink-0 rounded-full px-2 py-0.5 text-xs font-normal">
        Refund
      </span>
    </div>
  ) : (
    link
  );
}
