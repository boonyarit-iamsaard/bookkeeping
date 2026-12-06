// biome-ignore lint/style/useFilenamingConvention: TanStack Router dynamic params must be valid JavaScript identifiers.
import { carriesOwnTags } from "@bookkeeping/domain/transactions";
import { useSuspenseQuery } from "@tanstack/react-query";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import {
  categoryQueries,
  tagQueries,
  transactionQueries,
  walletQueries,
} from "@/core/api/queries";
import { isSignedInPathname } from "@/core/router/router";
import {
  parseRowOrigin,
  rowSearchSchema,
} from "@/features/transactions/capture-origin";
import { HistoryErrorBoundary } from "@/features/transactions/components/history-error-boundary";
import type { TransactionEntry } from "@/features/transactions/components/transaction-entry-content";
import { loadOwnedTransaction } from "@/features/transactions/owned-transaction";
import {
  TransactionEntryDesktop,
  TransactionEntryDesktopError,
  TransactionEntryDesktopLoading,
} from "@/features/transactions/screens/transaction-entry.desktop";
import {
  TransactionEntryPhone,
  TransactionEntryPhoneLoading,
} from "@/features/transactions/screens/transaction-entry.phone";
import { useIsDesktop } from "@/shared/hooks/use-is-desktop";

function EditTransactionPage() {
  const { transactionId } = Route.useParams();
  const { origin } = Route.useSearch();
  const router = useRouter();
  const desktop = useIsDesktop();
  const { data: transaction } = useSuspenseQuery(
    transactionQueries.detail(transactionId),
  );
  // Only desktop row menus carry an origin; phone keeps its own returns.
  const rowOrigin = desktop
    ? parseRowOrigin(origin, (pathname) => isSignedInPathname(router, pathname))
    : undefined;
  const entry = {
    kind: "correct",
    transactionId: transaction.id,
    transactionType: transaction.type,
    rowOrigin,
  } satisfies TransactionEntry;
  return desktop ? (
    <TransactionEntryDesktop entry={entry} />
  ) : (
    <TransactionEntryPhone entry={entry} />
  );
}

function EditTransactionLoading() {
  return useIsDesktop() ? (
    <TransactionEntryDesktopLoading title="Edit transaction" fixedType />
  ) : (
    <TransactionEntryPhoneLoading title="Edit transaction" />
  );
}

function EditTransactionError(props: Readonly<ErrorComponentProps>) {
  return useIsDesktop() ? (
    <TransactionEntryDesktopError reset={props.reset} />
  ) : (
    <HistoryErrorBoundary {...props} />
  );
}

export const Route = createFileRoute("/_app/transactions/$transactionId_/edit")(
  {
    head: () => ({ meta: [{ title: "Edit transaction" }] }),
    validateSearch: rowSearchSchema,
    loader: async ({ context, params }) => {
      const transaction = await loadOwnedTransaction(
        context.queryClient,
        params.transactionId,
      );

      // A refund shows its expense; an expense shows what it has refunded.
      const refundedExpenseId = transaction.refundOf?.id ?? transaction.id;
      await Promise.all([
        context.queryClient.ensureQueryData(walletQueries.list()),
        context.queryClient.ensureQueryData(categoryQueries.list()),
        carriesOwnTags(transaction)
          ? context.queryClient.ensureQueryData(tagQueries.list())
          : undefined,
        transaction.refundOf
          ? context.queryClient.ensureQueryData(
              transactionQueries.detail(refundedExpenseId),
            )
          : undefined,
        transaction.refundOf
          ? context.queryClient.ensureQueryData(
              transactionQueries.refunds(refundedExpenseId, {
                excluding: transaction.id,
              }),
            )
          : undefined,
        transaction.type === "expense"
          ? context.queryClient.ensureQueryData(
              transactionQueries.refunds(transaction.id),
            )
          : undefined,
      ]);
    },
    staticData: { form: true },
    pendingComponent: EditTransactionLoading,
    errorComponent: EditTransactionError,
    component: EditTransactionPage,
  },
);
