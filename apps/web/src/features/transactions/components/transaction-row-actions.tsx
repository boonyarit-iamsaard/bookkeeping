import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { formatApiMoneyInput } from "@/core/api/money";
import type { components } from "@/core/api/openapi.gen";
import { DeleteTransactionDialog } from "@/features/transactions/components/delete-transaction-button";
import { TransactionRowMenu } from "@/features/transactions/components/transaction-row-menu";
import { walletName } from "@/features/transactions/components/transaction-table";

type ApiTransaction = components["schemas"]["Transaction"];

interface TransactionRowActionsProps {
  children: (
    renderRowActions: (
      transaction: Readonly<ApiTransaction>,
    ) => React.ReactNode,
  ) => React.ReactNode;
}

/**
 * Gives a table its row menus and the Delete confirmation they open; Edit and
 * Refund are links to their pages.
 */
export function TransactionRowActions({
  children,
}: Readonly<TransactionRowActionsProps>) {
  const navigate = useNavigate();
  const [deleting, setDeleting] = useState<ApiTransaction | null>(null);

  return (
    <>
      {children((transaction) => (
        <TransactionRowMenu
          transaction={transaction}
          onDelete={() => setDeleting(transaction)}
        />
      ))}
      {deleting && (
        <DeleteTransactionDialog
          key={deleting.id}
          transaction={{
            id: deleting.id,
            type: deleting.type,
            amountText: formatApiMoneyInput(deleting.amount),
            transactionDate: deleting.transactionDate,
          }}
          walletName={walletName(deleting.wallet)}
          destinationWalletName={
            deleting.destinationWallet
              ? walletName(deleting.destinationWallet)
              : undefined
          }
          open
          onOpenChange={() => setDeleting(null)}
          onDeleted={() => {
            setDeleting(null);
            // Stays on the page and filters it was deleted from.
            return navigate({
              to: ".",
              search: (previous) => ({
                ...previous,
                created: undefined,
                deleted: 1,
              }),
            });
          }}
        />
      )}
    </>
  );
}
