import { Dialog } from "@base-ui/react/dialog";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import type { components } from "@/core/api/openapi.gen";
import { walletQueries } from "@/core/api/queries";
import { WalletFormDesktop } from "@/features/wallets/screens/wallet-form.desktop";
import { WalletManagementBody } from "@/features/wallets/screens/wallet-management.desktop";
import type { EntryDrawerHost } from "@/shared/components/form/entry-drawer";
import {
  EntryDrawer,
  EntrySavedNotice,
  useEntryDrawer,
} from "@/shared/components/form/entry-drawer";
import { Button } from "@/shared/components/ui/button";

type Wallet = components["schemas"]["Wallet"];

type WalletDrawerView =
  | { kind: "new" }
  | {
      kind: "manage";
      walletId: string;
      walletName: string;
      fromWalletPage: boolean;
    };

type WalletDrawerSaved =
  | { kind: "created"; wallet: Wallet }
  | { kind: "corrected" };

export interface OpenWalletManagementOptions {
  walletId: string;
  walletName: string;
  fromWalletPage?: boolean;
}

type OpenWalletManagementFn = (options: OpenWalletManagementOptions) => void;

interface DrawerSavedWallet {
  id: string | undefined;
  reportVisible: (visible: boolean) => void;
}

interface DeletedRedirectNotice {
  href: string;
  seen: boolean;
}

const OpenNewWalletDrawer = createContext<(() => void) | null>(null);
const OpenWalletManagementDrawer = createContext<OpenWalletManagementFn | null>(
  null,
);
const DrawerSavedWalletContext = createContext<DrawerSavedWallet | null>(null);

/**
 * Opens New wallet in the desktop right-hand drawer, or returns null below
 * 1024px so triggers fall back to route navigation.
 */
export function useOpenNewWalletDrawer(): (() => void) | null {
  return useContext(OpenNewWalletDrawer);
}

/**
 * Opens Wallet management in the desktop right-hand drawer, or returns null
 * below 1024px so triggers fall back to route navigation.
 */
export function useOpenWalletManagementDrawer(): OpenWalletManagementFn | null {
  return useContext(OpenWalletManagementDrawer);
}

/**
 * Reports whether the wallet just saved from the drawer is among `shown`, so
 * the floating notice appears only when it is not, and returns its id to
 * highlight.
 */
export function useDrawerSavedWalletHighlight(
  shown: readonly { id: string }[],
): string | undefined {
  const saved = useContext(DrawerSavedWalletContext);
  const id = saved?.id;
  const visible = Boolean(id && shown.some((wallet) => wallet.id === id));
  const report = saved?.reportVisible;
  useLayoutEffect(() => {
    report?.(visible);
    return () => report?.(false);
  }, [report, visible]);
  return id;
}

interface ManageWalletDrawerContentProps {
  walletId: string;
  onDirtyChange: (dirty: boolean) => void;
  onOpeningCorrected: () => void;
  onDeleted: () => Promise<void> | void;
}

function ManageWalletDrawerContent({
  walletId,
  onDirtyChange,
  onOpeningCorrected,
  onDeleted,
}: Readonly<ManageWalletDrawerContentProps>) {
  const { data: wallet } = useSuspenseQuery(walletQueries.detail(walletId));
  return (
    <WalletManagementBody
      wallet={wallet}
      hosted
      onDirtyChange={onDirtyChange}
      onOpeningCorrected={onOpeningCorrected}
      onDeleted={onDeleted}
      renderDismiss={(label) => (
        <Dialog.Close
          render={<Button type="button" variant="ghost" size="lg" />}
        >
          {label}
        </Dialog.Close>
      )}
    />
  );
}

function drawerTitle(view: WalletDrawerView | null): string {
  return view?.kind === "manage" ? view.walletName : "New wallet";
}

function drawerViewKey(
  view: WalletDrawerView | null,
  generation: number,
): string | undefined {
  if (!view) {
    return undefined;
  }
  return view.kind === "manage"
    ? `manage:${view.walletId}:${generation}`
    : `new:${generation}`;
}

function drawerLoadError(view: WalletDrawerView | null): string {
  return view?.kind === "manage"
    ? "This wallet could not load. Try again; nothing has been saved."
    : "This form could not load. Try again; nothing has been saved.";
}

interface WalletDrawerProps {
  children: React.ReactNode;
}

/**
 * Desktop shell-level wallet drawer host. Keeps New wallet and Wallet
 * management over the current screen without changing the URL; Save closes it,
 * refreshes reads in place, and leaves a floating notice when needed.
 */
export function WalletDrawer({ children }: Readonly<WalletDrawerProps>) {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    activeView,
    generation,
    saved,
    deleted,
    open,
    close,
    dismissSaved,
    dismissDeleted,
    drawer,
    host,
  } = useEntryDrawer<WalletDrawerView, WalletDrawerSaved>();
  const [visibleOnScreen, setVisibleOnScreen] = useState(false);
  const [redirectDeleted, setRedirectDeleted] =
    useState<DeletedRedirectNotice | null>(null);

  if (redirectDeleted) {
    if (!redirectDeleted.seen && location.href === redirectDeleted.href) {
      setRedirectDeleted({ href: redirectDeleted.href, seen: true });
    } else if (redirectDeleted.seen && location.href !== redirectDeleted.href) {
      setRedirectDeleted(null);
    }
  }

  const openNewWallet = useCallback(() => {
    setRedirectDeleted(null);
    open({ kind: "new" });
  }, [open]);

  const openManageWallet = useCallback<OpenWalletManagementFn>(
    ({ walletId, walletName, fromWalletPage = false }) => {
      setRedirectDeleted(null);
      open({ kind: "manage", walletId, walletName, fromWalletPage });
    },
    [open],
  );

  const newWalletHost = useMemo<EntryDrawerHost<Wallet>>(
    () => ({
      onSaved: (wallet) => host.onSaved({ kind: "created", wallet }),
      onDirtyChange: host.onDirtyChange,
    }),
    [host],
  );

  const handleOpeningCorrected = useCallback(() => {
    host.onSaved({ kind: "corrected" });
  }, [host]);

  const handleManageDeleted = useCallback(async () => {
    if (activeView?.kind === "manage" && activeView.fromWalletPage) {
      close();
      setRedirectDeleted({ href: "/wallets", seen: false });
      await navigate({ to: "/wallets" });
      return;
    }
    host.onDeleted?.();
  }, [activeView, close, host, navigate]);

  const handleDismissDeleted = useCallback(() => {
    dismissDeleted();
    setRedirectDeleted(null);
  }, [dismissDeleted]);

  const savedId = saved?.kind === "created" ? saved.wallet.id : undefined;
  const savedWallet = useMemo<DrawerSavedWallet>(
    () => ({ id: savedId, reportVisible: setVisibleOnScreen }),
    [savedId],
  );

  const showDeletedNotice =
    (deleted !== null && !deleted.inDrawer) ||
    redirectDeleted?.href === location.href;

  return (
    <OpenNewWalletDrawer.Provider value={openNewWallet}>
      <OpenWalletManagementDrawer.Provider value={openManageWallet}>
        <DrawerSavedWalletContext.Provider value={savedWallet}>
          {children}
          {saved?.kind === "created" && !visibleOnScreen && (
            <EntrySavedNotice
              key={`saved:${generation}`}
              onDismiss={dismissSaved}
            >
              <span className="font-semibold">Saved.</span>{" "}
              <Link
                to="/wallets/$walletId"
                params={{ walletId: saved.wallet.id }}
                className="text-link font-semibold underline underline-offset-4"
              >
                View wallet
              </Link>
            </EntrySavedNotice>
          )}
          {saved?.kind === "corrected" && (
            <EntrySavedNotice
              key={`corrected:${generation}`}
              autoDismiss
              onDismiss={dismissSaved}
            >
              Opening balance corrected.
            </EntrySavedNotice>
          )}
          {showDeletedNotice && (
            <EntrySavedNotice
              key={`deleted:${generation}`}
              autoDismiss
              onDismiss={handleDismissDeleted}
            >
              Wallet deleted.
            </EntrySavedNotice>
          )}
          <EntryDrawer
            {...drawer}
            title={drawerTitle(activeView)}
            viewKey={drawerViewKey(activeView, generation)}
            loadError={drawerLoadError(activeView)}
          >
            {activeView?.kind === "new" && (
              <WalletFormDesktop key={generation} host={newWalletHost} />
            )}
            {activeView?.kind === "manage" && (
              <ManageWalletDrawerContent
                key={`${activeView.walletId}:${generation}`}
                walletId={activeView.walletId}
                onDirtyChange={host.onDirtyChange}
                onOpeningCorrected={handleOpeningCorrected}
                onDeleted={handleManageDeleted}
              />
            )}
          </EntryDrawer>
        </DrawerSavedWalletContext.Provider>
      </OpenWalletManagementDrawer.Provider>
    </OpenNewWalletDrawer.Provider>
  );
}
