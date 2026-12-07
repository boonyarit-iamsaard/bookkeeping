import { Link } from "@tanstack/react-router";
import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import type { components } from "@/core/api/openapi.gen";
import { WalletFormDesktop } from "@/features/wallets/screens/wallet-form.desktop";
import {
  EntryDrawer,
  EntrySavedNotice,
  useEntryDrawer,
} from "@/shared/components/form/entry-drawer";

type Wallet = components["schemas"]["Wallet"];

interface WalletDrawerView {
  kind: "new";
}

interface DrawerSavedWallet {
  id: string | undefined;
  reportVisible: (visible: boolean) => void;
}

const OpenNewWalletDrawer = createContext<(() => void) | null>(null);
const DrawerSavedWalletContext = createContext<DrawerSavedWallet | null>(null);

/**
 * Opens New wallet in the desktop right-hand drawer, or returns null below
 * 1024px so triggers fall back to route navigation.
 */
export function useOpenNewWalletDrawer(): (() => void) | null {
  return useContext(OpenNewWalletDrawer);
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

interface WalletDrawerProps {
  children: (openNewWallet: () => void) => React.ReactNode;
}

/**
 * Desktop shell-level wallet drawer host. Keeps New wallet over the current
 * screen without changing the URL; Save closes it, refreshes reads in place,
 * and leaves a View wallet notice when the screen does not show the wallet.
 */
export function WalletDrawer({ children }: Readonly<WalletDrawerProps>) {
  const { activeView, generation, saved, open, drawer, host } = useEntryDrawer<
    WalletDrawerView,
    Wallet
  >();
  const [visibleOnScreen, setVisibleOnScreen] = useState(false);
  const openNewWallet = useCallback(() => open({ kind: "new" }), [open]);
  const savedId = saved?.id;
  const savedWallet = useMemo<DrawerSavedWallet>(
    () => ({ id: savedId, reportVisible: setVisibleOnScreen }),
    [savedId],
  );

  return (
    <OpenNewWalletDrawer.Provider value={openNewWallet}>
      <DrawerSavedWalletContext.Provider value={savedWallet}>
        {children(openNewWallet)}
        {saved !== null && !visibleOnScreen && (
          <EntrySavedNotice>
            <span className="font-semibold">Saved.</span>{" "}
            <Link
              to="/wallets/$walletId"
              params={{ walletId: saved.id }}
              className="text-link font-semibold underline underline-offset-4"
            >
              View wallet
            </Link>
          </EntrySavedNotice>
        )}
        <EntryDrawer
          {...drawer}
          title="New wallet"
          viewKey={activeView ? `new:${generation}` : undefined}
          loadError="This form could not load. Try again; nothing has been saved."
        >
          {activeView?.kind === "new" && (
            <WalletFormDesktop key={generation} host={host} />
          )}
        </EntryDrawer>
      </DrawerSavedWalletContext.Provider>
    </OpenNewWalletDrawer.Provider>
  );
}
