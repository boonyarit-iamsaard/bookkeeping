import type { ErrorComponentProps } from "@tanstack/react-router";
import { createFileRoute } from "@tanstack/react-router";
import {
  categoryQueries,
  tagQueries,
  transactionQueries,
  walletQueries,
} from "@/core/api/queries";
import { RootErrorBoundary } from "@/core/shell/root-error-boundary";
import {
  captureSearchSchema,
  fallbackCaptureOrigin,
} from "@/features/transactions/capture-origin";
import type { TransactionEntry } from "@/features/transactions/components/transaction-entry-content";
import { useEntryOrigin } from "@/features/transactions/hooks/use-entry-origin";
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

function NewTransactionPage() {
  const desktop = useIsDesktop();
  const search = Route.useSearch();
  const parsedOrigin = useEntryOrigin(search.origin);
  const captureOrigin = desktop
    ? fallbackCaptureOrigin("desktop")
    : (parsedOrigin ?? fallbackCaptureOrigin("phone"));
  const entry = {
    kind: "record",
    captureOrigin,
    requestedWalletId: search.wallet,
  } satisfies TransactionEntry;
  return desktop ? (
    <TransactionEntryDesktop entry={entry} />
  ) : (
    <TransactionEntryPhone entry={entry} />
  );
}

function NewTransactionLoading() {
  return useIsDesktop() ? (
    <TransactionEntryDesktopLoading title="New transaction" />
  ) : (
    <TransactionEntryPhoneLoading title="New transaction" />
  );
}

function NewTransactionError(props: Readonly<ErrorComponentProps>) {
  return <TransactionEntryError {...props} phoneError={RootErrorBoundary} />;
}

export const Route = createFileRoute("/_app/transactions/new")({
  head: () => ({ meta: [{ title: "New transaction" }] }),
  validateSearch: captureSearchSchema,
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.query({
        ...walletQueries.list(),
        staleTime: "static",
      }),
      context.queryClient.query({
        ...categoryQueries.list(),
        staleTime: "static",
      }),
      context.queryClient.query({ ...tagQueries.list(), staleTime: "static" }),
      context.queryClient.query({
        ...transactionQueries.entryDefaults(),
        staleTime: "static",
      }),
    ]);
  },
  pendingComponent: NewTransactionLoading,
  errorComponent: NewTransactionError,
  staticData: { form: true },
  component: NewTransactionPage,
});
