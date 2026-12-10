// biome-ignore lint/style/useFilenamingConvention: TanStack Router dynamic params must be valid JavaScript identifiers.
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Navigate } from "@tanstack/react-router";
import { categoryQueries, transactionQueries } from "@/core/api/queries";
import { HistoryErrorBoundary } from "@/features/transactions/components/history-error-boundary";
import { loadOwnedTransaction } from "@/features/transactions/owned-transaction";
import {
  TransactionDetailPhone,
  TransactionDetailPhoneLoading,
} from "@/features/transactions/screens/transaction-detail.phone";
import { TransactionEntryDesktopLoading } from "@/features/transactions/screens/transaction-entry.desktop";
import { useIsDesktop } from "@/shared/hooks/use-is-desktop";

function TransactionDetailPage() {
  const { transactionId } = Route.useParams();
  const desktop = useIsDesktop();
  const { data: transaction } = useSuspenseQuery(
    transactionQueries.detail(transactionId),
  );
  // Desktop has no detail screen: a transaction opens on its Correction (ADR 0020).
  return desktop ? (
    <Navigate
      to="/transactions/$transactionId/edit"
      params={{ transactionId }}
      replace
    />
  ) : (
    <TransactionDetailPhone transaction={transaction} />
  );
}

function TransactionDetailLoading() {
  return useIsDesktop() ? (
    <TransactionEntryDesktopLoading title="Edit transaction" fixedType />
  ) : (
    <TransactionDetailPhoneLoading />
  );
}

export const Route = createFileRoute("/_app/transactions/$transactionId")({
  head: () => ({ meta: [{ title: "Transaction" }] }),
  loader: async ({ context, params }) => {
    const [transaction] = await Promise.all([
      loadOwnedTransaction(context.queryClient, params.transactionId),
      context.queryClient.query({
        ...categoryQueries.list(),
        staleTime: "static",
      }),
    ]);
    if (transaction.type === "expense") {
      await context.queryClient.query({
        ...transactionQueries.refunds(params.transactionId),
        staleTime: "static",
      });
    }
  },
  pendingComponent: TransactionDetailLoading,
  errorComponent: HistoryErrorBoundary,
  component: TransactionDetailPage,
});
