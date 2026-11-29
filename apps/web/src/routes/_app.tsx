import {
  createFileRoute,
  Outlet,
  redirect,
  useLocation,
  useMatch,
} from "@tanstack/react-router";
import { readSession } from "@/core/auth/session";
import { DesktopShell } from "@/core/shell/desktop-shell";
import { useIsFormScreen } from "@/core/shell/form-screen";
import { TabBar } from "@/core/shell/tab-bar";
import { AccountMenu } from "@/features/auth/components/account-menu";
import { captureSearchForLocation } from "@/features/transactions/capture-origin";
import { RecordTransactionDialog } from "@/features/transactions/components/record-transaction-dialog";
import { cn } from "@/shared/helpers/cn";
import { useIsDesktop } from "@/shared/hooks/use-is-desktop";

function AppLayout() {
  const { session } = Route.useRouteContext();
  const isDesktop = useIsDesktop();
  const isFormScreen = useIsFormScreen();
  const location = useLocation();
  const transactions = useMatch({
    from: "/_app/transactions/",
    shouldThrow: false,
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
      <RecordTransactionDialog captureSearch={captureSearch}>
        {(openRecord) => (
          <DesktopShell
            accountMenu={<AccountMenu email={session.user.email} />}
            captureSearch={captureSearch}
            // On a form page ＋ navigates, so two forms never share field ids.
            onNewTransaction={isFormScreen ? undefined : openRecord}
            // Transactions and Wallets carry their own Iris action in the title row;
            // a load error has none, so the top bar keeps New transaction there.
            hideNewTransaction={
              (transactions !== undefined && transactions.status !== "error") ||
              (wallets !== undefined && wallets.status !== "error")
            }
          >
            <Outlet />
          </DesktopShell>
        )}
      </RecordTransactionDialog>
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
