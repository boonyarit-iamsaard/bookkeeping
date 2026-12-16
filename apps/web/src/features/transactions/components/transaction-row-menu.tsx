import { formatCalendarDate } from "@bookkeeping/domain/dates";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { EllipsisVertical, Pencil, Trash2, Undo2 } from "lucide-react";
import { useState } from "react";
import type { components } from "@/core/api/openapi.gen";
import { transactionQueries } from "@/core/api/queries";
import { categoryLabel } from "@/features/categories/category-search";
import {
  useOpenCorrectionDrawer,
  useOpenRefundDrawer,
} from "@/features/transactions/components/transaction-drawer";
import { canRecordRefund } from "@/features/transactions/linked-expense";
import { TRANSACTION_TYPE_LABELS } from "@/features/transactions/transaction-labels";
import { Button } from "@/shared/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLinkItem,
  DropdownMenuTrigger,
} from "@/shared/components/ui/dropdown-menu";
import { openInPlace } from "@/shared/helpers/plain-click";

type ApiTransaction = components["schemas"]["Transaction"];

interface TransactionRowMenuProps {
  transaction: Readonly<ApiTransaction>;
  onDelete: () => void;
}

/**
 * A row's actions beside its link to the Correction page: Edit opens Correction
 * (in the drawer on desktop, keeping link semantics for modified clicks), Refund
 * renders a fixed slot for expenses (loading -> enabled Refund or disabled
 * Fully refunded) so Delete never shifts, and Delete confirms in place.
 */
export function TransactionRowMenu({
  transaction,
  onDelete,
}: Readonly<TransactionRowMenuProps>) {
  const [open, setOpen] = useState(false);
  const { data: refunds, isPending } = useQuery({
    ...transactionQueries.refunds(transaction.id),
    enabled: open && transaction.type === "expense",
  });
  const openCorrection = useOpenCorrectionDrawer();
  const openRefund = useOpenRefundDrawer();
  const name = transaction.category
    ? categoryLabel(transaction.category)
    : TRANSACTION_TYPE_LABELS[transaction.type];

  function renderRefundSlot() {
    if (isPending) {
      return (
        <DropdownMenuItem disabled>
          <Undo2 aria-hidden="true" strokeWidth={1.75} />
          Checking…
        </DropdownMenuItem>
      );
    }
    if (refunds && canRecordRefund(refunds)) {
      return (
        <DropdownMenuLinkItem
          render={
            <Link
              to="/transactions/$transactionId/refund"
              params={{ transactionId: transaction.id }}
              onClick={openInPlace(
                openRefund
                  ? () => openRefund({ expenseId: transaction.id })
                  : null,
              )}
            />
          }
        >
          <Undo2 aria-hidden="true" strokeWidth={1.75} />
          Refund
        </DropdownMenuLinkItem>
      );
    }
    return (
      <DropdownMenuItem disabled>
        <Undo2 aria-hidden="true" strokeWidth={1.75} />
        {refunds ? "Fully refunded" : "Refund unavailable"}
      </DropdownMenuItem>
    );
  }

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon-sm" />}
        // Above the row's stretched link, so the button is its own target.
        className="relative z-1"
        aria-label={`Actions for ${name} on ${formatCalendarDate(transaction.transactionDate)}`}
      >
        <EllipsisVertical aria-hidden="true" strokeWidth={1.75} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuLinkItem
          render={
            <Link
              to="/transactions/$transactionId/edit"
              params={{ transactionId: transaction.id }}
              onClick={openInPlace(
                openCorrection
                  ? () =>
                      openCorrection({
                        transactionId: transaction.id,
                        transactionType: transaction.type,
                      })
                  : null,
              )}
            />
          }
        >
          <Pencil aria-hidden="true" strokeWidth={1.75} />
          Edit
        </DropdownMenuLinkItem>
        {transaction.type === "expense" && renderRefundSlot()}
        <DropdownMenuItem variant="destructive" onClick={onDelete}>
          <Trash2 aria-hidden="true" strokeWidth={1.75} />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
