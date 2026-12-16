import type { CategoryKind } from "@bookkeeping/domain/categories";
import {
  createFileRoute,
  Outlet,
  redirect,
  useLocation,
  useMatch,
  useMatches,
} from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { readSession } from "@/core/auth/session";
import { DesktopShell } from "@/core/shell/desktop-shell";
import { useIsFormScreen } from "@/core/shell/form-screen";
import { TabBar } from "@/core/shell/tab-bar";
import { AccountMenu } from "@/features/auth/components/account-menu";
import {
  CategoryDrawer,
  useOpenNewCategoryDrawer,
} from "@/features/categories/components/category-drawer";
import { TagDrawer } from "@/features/tags/components/tag-drawer";
import { captureSearchForLocation } from "@/features/transactions/capture-origin";
import {
  TransactionDrawer,
  useOpenNewTransactionDrawer,
} from "@/features/transactions/components/transaction-drawer";
import { NewWalletLink } from "@/features/wallets/components/new-wallet-link";
import {
  useOpenNewWalletDrawer,
  WalletDrawer,
} from "@/features/wallets/components/wallet-drawer";
import { EntryDrawerGroup } from "@/shared/components/form/entry-drawer";
import { Button } from "@/shared/components/ui/button";
import { cn } from "@/shared/helpers/cn";
import { useIsDesktop } from "@/shared/hooks/use-is-desktop";

/** The transaction entry screens, which are New transaction already. */
const ENTRY_ROUTE_IDS: ReadonlySet<string> = new Set([
  "/_app/transactions/new",
  "/_app/transactions/$transactionId_/edit",
  "/_app/transactions/$transactionId_/refund",
]);

interface DesktopPrimaryActionOptions {
  showNewWallet: boolean;
  showNewCategory: boolean;
  isFormScreen: boolean;
  isEntryScreen: boolean;
  onOpenNewWallet?: () => void;
  onOpenNewCategory?: () => void;
}

function desktopPrimaryAction({
  showNewWallet,
  showNewCategory,
  isFormScreen,
  isEntryScreen,
  onOpenNewWallet,
  onOpenNewCategory,
}: Readonly<DesktopPrimaryActionOptions>) {
  if (showNewWallet) {
    return (
      <NewWalletLink
        variant="default"
        // On a form page it navigates, so two forms never share field ids.
        onOpen={isFormScreen ? undefined : onOpenNewWallet}
      />
    );
  }
  if (showNewCategory) {
    return (
      <Button
        type="button"
        variant="default"
        size="lg"
        onClick={() => onOpenNewCategory?.()}
      >
        <Plus data-icon="inline-start" />
        New category
      </Button>
    );
  }
  if (isEntryScreen) {
    return null;
  }
  return undefined;
}

interface DesktopDrawersProps {
  children: React.ReactNode;
}

function DesktopDrawers({ children }: Readonly<DesktopDrawersProps>) {
  return (
    <EntryDrawerGroup>
      <TransactionDrawer>
        <WalletDrawer>
          <CategoryDrawer>
            <TagDrawer>{children}</TagDrawer>
          </CategoryDrawer>
        </WalletDrawer>
      </TransactionDrawer>
    </EntryDrawerGroup>
  );
}

interface DesktopAppChromeProps {
  email: string;
  isFormScreen: boolean;
  captureWallet?: string;
}

function DesktopAppChrome({
  email,
  isFormScreen,
  captureWallet,
}: Readonly<DesktopAppChromeProps>) {
  const openNewTransaction = useOpenNewTransactionDrawer();
  const openNewWallet = useOpenNewWalletDrawer();
  const openNewCategory = useOpenNewCategoryDrawer();
  const isEntryScreen = useMatches({
    select: (matches) =>
      matches.some((match) => ENTRY_ROUTE_IDS.has(match.routeId)),
  });
  const wallets = useMatch({
    from: "/_app/wallets/",
    shouldThrow: false,
  });
  const categories = useMatch({
    from: "/_app/categories/",
    shouldThrow: false,
  });
  const activeCategoryKind: CategoryKind =
    categories?.search.kind === "income" ? "income" : "expense";

  return (
    <DesktopShell
      accountMenu={<AccountMenu email={email} />}
      captureWallet={captureWallet}
      // On a form page it navigates, so two forms never share field ids.
      onOpenNewTransaction={
        isFormScreen ? undefined : (openNewTransaction ?? undefined)
      }
      primaryAction={desktopPrimaryAction({
        showNewWallet: wallets !== undefined,
        showNewCategory: categories !== undefined,
        isFormScreen,
        isEntryScreen,
        onOpenNewWallet: openNewWallet ?? undefined,
        onOpenNewCategory: openNewCategory
          ? () => openNewCategory({ kind: activeCategoryKind })
          : undefined,
      })}
    >
      <Outlet />
    </DesktopShell>
  );
}

function AppLayout() {
  const { session } = Route.useRouteContext();
  const isDesktop = useIsDesktop();
  const isFormScreen = useIsFormScreen();
  const location = useLocation();
  const captureSearch = captureSearchForLocation({
    pathname: location.pathname,
    searchStr: location.searchStr,
  });

  if (isDesktop) {
    return (
      <DesktopDrawers>
        <DesktopAppChrome
          email={session.user.email}
          isFormScreen={isFormScreen}
          captureWallet={captureSearch.wallet}
        />
      </DesktopDrawers>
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
