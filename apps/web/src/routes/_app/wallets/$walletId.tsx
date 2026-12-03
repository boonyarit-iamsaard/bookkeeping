// biome-ignore lint/style/useFilenamingConvention: TanStack Router dynamic params must be valid JavaScript identifiers.
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  categoryQueries,
  tagQueries,
  transactionQueries,
  walletQueries,
} from "@/core/api/queries";
import { walletHistorySearchSchema } from "@/features/transactions/history-schema";
import {
  buildWalletHistoryView,
  walletHistoryReadSearch,
} from "@/features/transactions/history-view";
import { WalletPageErrorBoundary } from "@/features/wallets/components/wallet-page-error-boundary";
import {
  WalletDesktop,
  WalletDesktopLoading,
} from "@/features/wallets/screens/wallet.desktop";
import {
  WalletPhone,
  WalletPhoneLoading,
} from "@/features/wallets/screens/wallet.phone";
import { isDesktopViewport, useIsDesktop } from "@/shared/hooks/use-is-desktop";

function WalletPage() {
  const { walletId } = Route.useParams();
  const desktop = useIsDesktop();
  const search = Route.useSearch();
  const { data: wallet } = useSuspenseQuery(walletQueries.detail(walletId));
  return desktop ? (
    <WalletDesktop wallet={wallet} search={search} />
  ) : (
    <WalletPhone wallet={wallet} search={search} />
  );
}

function WalletPageLoading() {
  return useIsDesktop() ? <WalletDesktopLoading /> : <WalletPhoneLoading />;
}

export const Route = createFileRoute("/_app/wallets/$walletId")({
  validateSearch: walletHistorySearchSchema,
  loaderDeps: ({ search }) => ({ search }),
  loader: async ({ context, params, deps }) => {
    const desktop = isDesktopViewport();
    const view = buildWalletHistoryView(
      params.walletId,
      walletHistoryReadSearch(deps.search, { desktop }),
    );
    const [wallet] = await Promise.all([
      context.queryClient.ensureQueryData(
        walletQueries.detail(params.walletId),
      ),
      view.state === "valid" &&
        context.queryClient.ensureQueryData(transactionQueries.list(view.list)),
      // Rows take their category color from this read.
      context.queryClient.ensureQueryData(categoryQueries.list()),
      desktop && context.queryClient.ensureQueryData(tagQueries.list()),
    ]);
    return { walletName: wallet.name };
  },
  // After the loader, so its data is typed here.
  head: ({ loaderData }) => ({
    meta: [{ title: loaderData?.walletName ?? "Wallet" }],
  }),
  pendingComponent: WalletPageLoading,
  errorComponent: WalletPageErrorBoundary,
  component: WalletPage,
});
