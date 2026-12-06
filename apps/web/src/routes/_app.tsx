import {
  createFileRoute,
  Outlet,
  redirect,
  useLocation,
  useMatch,
  useMatches,
} from "@tanstack/react-router";
import { readSession } from "@/core/auth/session";
import { DesktopShell } from "@/core/shell/desktop-shell";
import { useIsFormScreen } from "@/core/shell/form-screen";
import { TabBar } from "@/core/shell/tab-bar";
import { AccountMenu } from "@/features/auth/components/account-menu";
import { captureSearchForLocation } from "@/features/transactions/capture-origin";
import { NewWalletDialog } from "@/features/wallets/components/new-wallet-dialog";
import { NewWalletLink } from "@/features/wallets/components/new-wallet-link";
import { cn } from "@/shared/helpers/cn";
import { useIsDesktop } from "@/shared/hooks/use-is-desktop";

/** The transaction entry screens, which are New transaction already. */
const ENTRY_ROUTE_IDS: readonly string[] = [
  "/_app/transactions/new",
  "/_app/transactions/$transactionId_/edit",
  "/_app/transactions/$transactionId_/refund",
];

function AppLayout() {
  const { session } = Route.useRouteContext();
  const isDesktop = useIsDesktop();
  const isFormScreen = useIsFormScreen();
  const location = useLocation();
  const isEntryScreen = useMatches({
    select: (matches) =>
      matches.some((match) => ENTRY_ROUTE_IDS.includes(match.routeId)),
  });
  const wallets = useMatch({
    from: "/_app/wallets/",
    shouldThrow: false,
  });
  const captureSearch = captureSearchForLocation({
    pathname: location.pathname,
    searchStr: location.searchStr,
  });

  if (isDesktop) {
    return (
      <NewWalletDialog>
        {(openNewWallet) => (
          <DesktopShell
            accountMenu={<AccountMenu email={session.user.email} />}
            captureSearch={captureSearch}
            primaryAction={
              wallets !== undefined ? (
                <NewWalletLink
                  variant="default"
                  // On a form page it navigates, so two forms never share field ids.
                  onOpen={isFormScreen ? undefined : openNewWallet}
                />
              ) : isEntryScreen ? null : undefined
            }
          >
            <Outlet />
          </DesktopShell>
        )}
      </NewWalletDialog>
    );
  }

  return (
    <>
      {/*
       * The page ends above the tab bar, so nothing hides behind it, and
       * clips the title bar's full-bleed ground without breaking its pin.
       */}
      <div
        className={cn(
          "flex flex-1 flex-col overflow-x-clip",
          !isFormScreen && "pb-[calc(3.5rem+env(safe-area-inset-bottom))]",
        )}
      >
        <Outlet />
      </div>
      {!isFormScreen && <TabBar captureSearch={captureSearch} />}
    </>
  );
}

/**
 * The signed-in half of the app. The cached session is the optimistic check;
 * every API call is still authenticated by the cookie, and a refusal sends
 * the app back through here.
 */
export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ context }) => {
    const session = await readSession(context.queryClient);
    if (!session) {
      throw redirect({ to: "/sign-in" });
    }
    return { session };
  },
  component: AppLayout,
});
