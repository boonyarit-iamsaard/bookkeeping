// biome-ignore lint/style/useFilenamingConvention: TanStack Router dynamic params must be valid JavaScript identifiers.
import { createFileRoute, notFound } from "@tanstack/react-router";
import {
  categoryQueries,
  transactionQueries,
  walletQueries,
} from "@/core/api/queries";
import { entrySearchSchema } from "@/features/transactions/capture-origin";
import type { TransactionEntry } from "@/features/transactions/components/transaction-entry-content";
import { useEntryOrigin } from "@/features/transactions/hooks/use-entry-origin";
import { loadOwnedTransaction } from "@/features/transactions/owned-transaction";
import {
  TransactionEntryDesktop,
  TransactionEntryDesktopLoading,
} from "@/features/transactions/screens/transaction-entry.desktop";
import {
  TransactionEntryPhone,
  TransactionEntryPhoneLoading,
} from "@/features/transactions/screens/transaction-entry.phone";
import { TransactionEntryError } from "@/features/transactions/screens/transaction-entry-error";
import { useIsDesktop } from "@/shared/hooks/use-is-desktop";

function RefundPage() {
  const { transactionId } = Route.useParams();
  const { origin } = Route.useSearch();
  const desktop = useIsDesktop();
  const parsedOrigin = useEntryOrigin(origin);
  // Only desktop row menus carry an origin; phone keeps its own returns.
  const rowOrigin = desktop ? parsedOrigin : undefined;
  const entry = {
    kind: "refund",
    transactionId,
    rowOrigin,
  } satisfies TransactionEntry;
  return desktop ? (
    <TransactionEntryDesktop entry={entry} />
  ) : (
    <TransactionEntryPhone entry={entry} />
  );
}

function RefundLoading() {
  return useIsDesktop() ? (
    <TransactionEntryDesktopLoading title="Record refund" fixedType />
  ) : (
    <TransactionEntryPhoneLoading title="Record refund" />
  );
}

export const Route = createFileRoute(
  "/_app/transactions/$transactionId_/refund",
)({
  head: () => ({ meta: [{ title: "Record refund" }] }),
  validateSearch: entrySearchSchema,
  loader: async ({ context, params }) => {
    const expense = await loadOwnedTransaction(
      context.queryClient,
      params.transactionId,
    );
    if (expense.type !== "expense") {
      throw notFound();
    }
    await Promise.all([
      context.queryClient.ensureQueryData(
        transactionQueries.refunds(params.transactionId),
      ),
      context.queryClient.ensureQueryData(walletQueries.list()),
      context.queryClient.ensureQueryData(categoryQueries.list()),
    ]);
  },
  staticData: { form: true },
  pendingComponent: RefundLoading,
  errorComponent: TransactionEntryError,
  component: RefundPage,
});
