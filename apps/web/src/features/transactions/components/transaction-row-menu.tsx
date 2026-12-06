import { formatCalendarDate } from "@bookkeeping/domain/dates";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "@tanstack/react-router";
import { EllipsisVertical, Pencil, Trash2, Undo2 } from "lucide-react";
import { useState } from "react";
import type { components } from "@/core/api/openapi.gen";
import { transactionQueries } from "@/core/api/queries";
import { categoryLabel } from "@/features/categories/category-search";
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

type ApiTransaction = components["schemas"]["Transaction"];

interface TransactionRowMenuProps {
  transaction: Readonly<ApiTransaction>;
  onDelete: () => void;
}

/**
 * A row's actions: Edit and Refund link to their pages, Delete confirms in
 * place. Refund is offered for an expense once its refunds are read, and only
 * while an allowance is left; the read waits until the menu opens, so a page
 * of rows costs no extra requests.
 */
export function TransactionRowMenu({
  transaction,
  onDelete,
}: Readonly<TransactionRowMenuProps>) {
  const [open, setOpen] = useState(false);
  const { data: refunds } = useQuery({
    ...transactionQueries.refunds(transaction.id),
    enabled: open && transaction.type === "expense",
  });
  // Edit and Refund carry this page, filters and sort, so they return to it.
  const origin = useLocation({
    select: (location) => `${location.pathname}${location.searchStr}`,
  });
  const name = transaction.category
    ? categoryLabel(transaction.category)
    : TRANSACTION_TYPE_LABELS[transaction.type];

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
              search={{ origin }}
            />
          }
        >
          <Pencil aria-hidden="true" strokeWidth={1.75} />
          Edit
        </DropdownMenuLinkItem>
        {refunds && canRecordRefund(refunds) && (
          <DropdownMenuLinkItem
            render={
              <Link
                to="/transactions/$transactionId/refund"
                params={{ transactionId: transaction.id }}
                search={{ origin }}
              />
            }
          >
            <Undo2 aria-hidden="true" strokeWidth={1.75} />
            Refund
          </DropdownMenuLinkItem>
        )}
        <DropdownMenuItem variant="destructive" onClick={onDelete}>
          <Trash2 aria-hidden="true" strokeWidth={1.75} />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
