import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, notFound } from "@tanstack/react-router";
import { Wallet as WalletIcon } from "lucide-react";
import type { components } from "@/core/api/openapi.gen";
import { transactionQueries, walletQueries } from "@/core/api/queries";
import type { CaptureOrigin } from "@/features/transactions/capture-origin";
import type {
  SavedDrawerTransaction,
  TransactionFormProps,
} from "@/features/transactions/hooks/use-transaction-entry-form";
import { linkedExpenseView } from "@/features/transactions/linked-expense";
import { toWalletOptions } from "@/features/transactions/wallet-options";
import { EmptyState } from "@/shared/components/empty-state";
import type { EntryDrawerHost } from "@/shared/components/form/entry-drawer";
import { buttonVariants } from "@/shared/components/ui/button";

interface NoReceivingWalletProps {
  expenseId: string;
  originalWallet: components["schemas"]["TransactionWallet"];
}

function NoReceivingWallet({
  expenseId,
  originalWallet,
}: Readonly<NoReceivingWalletProps>) {
  return (
    <EmptyState
      icon={WalletIcon}
      headingId="no-wallet-heading"
      title="No active wallets"
      description={
        <>
          A refund lands in an active wallet.{" "}
          {originalWallet.archived
            ? `${originalWallet.name}, the expense’s wallet, is archived: unarchive it, or create another wallet, then record the refund.`
            : "Create a wallet or unarchive one, then record the refund."}
        </>
      }
      action={
        <>
          {originalWallet.archived && (
            <Link
              to="/wallets/$walletId/manage"
              params={{ walletId: originalWallet.id }}
              className={buttonVariants({ size: "lg" })}
            >
              Unarchive {originalWallet.name}
            </Link>
          )}
          <Link
            to="/wallets/new"
            className={buttonVariants({
              variant: originalWallet.archived ? "outline" : "default",
              size: "lg",
            })}
          >
            Create a wallet
          </Link>
          <Link
            to="/transactions/$transactionId"
            params={{ transactionId: expenseId }}
            className={buttonVariants({ variant: "ghost", size: "lg" })}
          >
            Back to the expense
          </Link>
        </>
      }
    />
  );
}

interface RecordRefundProps {
  expenseId: string;
  rowOrigin?: CaptureOrigin;
  /** The composition to record with; the route picks it. */
  formComponent: React.ComponentType<TransactionFormProps>;
  host?: EntryDrawerHost<SavedDrawerTransaction>;
}

/** The refund form for an expense, or what to do first when no wallet can receive it. */
export function RecordRefund({
  expenseId,
  rowOrigin,
  formComponent: Form,
  host,
}: Readonly<RecordRefundProps>) {
  const { data: expense } = useSuspenseQuery(
    transactionQueries.detail(expenseId),
  );
  const { data: refunds } = useSuspenseQuery(
    transactionQueries.refunds(expenseId),
  );
  const { data: walletCollection } = useSuspenseQuery(walletQueries.list());
  if (expense.type !== "expense") {
    throw notFound();
  }

  const wallets = toWalletOptions(walletCollection.items);
  const defaultWalletId =
    wallets.find((wallet) => wallet.id === expense.wallet.id)?.id ?? "";
  const linked = linkedExpenseView({ expense, refunds });

  return wallets.length > 0 ? (
    <Form
      wallets={wallets}
      mode={{ kind: "refund", expense: linked, defaultWalletId, rowOrigin }}
      host={host}
    />
  ) : (
    <NoReceivingWallet expenseId={expense.id} originalWallet={expense.wallet} />
  );
}
