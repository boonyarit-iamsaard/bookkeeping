import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { walletQueries } from "@/core/api/queries";
import {
  WalletsDesktop,
  WalletsDesktopLoading,
} from "@/features/wallets/screens/wallets.desktop";
import {
  WalletsPhone,
  WalletsPhoneLoading,
} from "@/features/wallets/screens/wallets.phone";
import { walletsSearchSchema } from "@/features/wallets/wallet-filters";
import { useIsDesktop } from "@/shared/hooks/use-is-desktop";

function WalletsPage() {
  const { data } = useSuspenseQuery(walletQueries.list());
  const search = Route.useSearch();
  return useIsDesktop() ? (
    <WalletsDesktop collection={data} search={search} />
  ) : (
    <WalletsPhone collection={data} createdId={search.created} />
  );
}

function WalletsLoading() {
  return useIsDesktop() ? <WalletsDesktopLoading /> : <WalletsPhoneLoading />;
}

export const Route = createFileRoute("/_app/wallets/")({
  head: () => ({ meta: [{ title: "Wallets" }] }),
  validateSearch: walletsSearchSchema,
  loader: ({ context }) =>
    context.queryClient.query({ ...walletQueries.list(), staleTime: "static" }),
  pendingComponent: WalletsLoading,
  component: WalletsPage,
});
