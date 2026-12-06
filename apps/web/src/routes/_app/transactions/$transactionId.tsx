// biome-ignore lint/style/useFilenamingConvention: TanStack Router dynamic params must be valid JavaScript identifiers.
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { categoryQueries, transactionQueries } from "@/core/api/queries";
import { HistoryErrorBoundary } from "@/features/transactions/components/history-error-boundary";
import { loadOwnedTransaction } from "@/features/transactions/owned-transaction";
import {
  TransactionDetailDesktop,
  TransactionDetailDesktopLoading,
} from "@/features/transactions/screens/transaction-detail.desktop";
import {
  TransactionDetailPhone,
  TransactionDetailPhoneLoading,
} from "@/features/transactions/screens/transaction-detail.phone";
import { useIsDesktop } from "@/shared/hooks/use-is-desktop";

function TransactionDetailPage() {
  const { transactionId } = Route.useParams();
  const { data: transaction } = useSuspenseQuery(
    transactionQueries.detail(transactionId),
  );
  return useIsDesktop() ? (
    <TransactionDetailDesktop transaction={transaction} />
  ) : (
    <TransactionDetailPhone transaction={transaction} />
  );
}

function TransactionDetailLoading() {
  return useIsDesktop() ? (
    <TransactionDetailDesktopLoading />
  ) : (
    <TransactionDetailPhoneLoading />
  );
}

export const Route = createFileRoute("/_app/transactions/$transactionId")({
  head: () => ({ meta: [{ title: "Transaction" }] }),
  loader: async ({ context, params }) => {
    const [transaction] = await Promise.all([
      loadOwnedTransaction(context.queryClient, params.transactionId),
      context.queryClient.ensureQueryData(categoryQueries.list()),
    ]);
    // An expense shows its refunds; a refund, its expense and what is left to refund.
    const refundedExpenseId = transaction.refundOf?.id ?? transaction.id;
    await Promise.all([
      transaction.refundOf
        ? context.queryClient.ensureQueryData(
            transactionQueries.detail(refundedExpenseId),
          )
        : undefined,
      transaction.type === "expense" || transaction.refundOf
        ? context.queryClient.ensureQueryData(
            transactionQueries.refunds(refundedExpenseId),
          )
        : undefined,
    ]);
  },
  pendingComponent: TransactionDetailLoading,
  errorComponent: HistoryErrorBoundary,
  component: TransactionDetailPage,
});
