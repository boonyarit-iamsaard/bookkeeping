import { Link, useLocation } from "@tanstack/react-router";
import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useState,
} from "react";
import type { CaptureOrigin } from "@/features/transactions/capture-origin";
import { captureSearchForLocation } from "@/features/transactions/capture-origin";
import { RecordTransaction } from "@/features/transactions/components/record-transaction";
import { TransactionFormDesktop } from "@/features/transactions/screens/transaction-form.desktop";
import { EntrySavedNotice } from "@/shared/components/form/entry-dialog";
import {
  EntryDrawer,
  useEntryDrawer,
} from "@/shared/components/form/entry-drawer";

interface TransactionDrawerView {
  kind: "new";
  captureOrigin: CaptureOrigin;
  requestedWalletId?: string;
}

interface OpenNewTransactionOptions {
  requestedWalletId?: string;
}

type OpenNewTransactionFn = (options?: OpenNewTransactionOptions) => void;

const OpenNewTransactionDrawer = createContext<OpenNewTransactionFn | null>(
  null,
);
const DrawerSavedTransactionId = createContext<string | undefined>(undefined);
const ReportDrawerSavedVisible = createContext<
  ((visible: boolean) => void) | null
>(null);

/**
 * Opens New transaction in the desktop right-hand drawer, or returns null
 * below 1024px so triggers fall back to route navigation.
 */
export function useOpenNewTransactionDrawer(): OpenNewTransactionFn | null {
  return useContext(OpenNewTransactionDrawer);
}

/** The transaction id just saved from the desktop drawer on this route, if any. */
export function useDrawerSavedTransactionId(): string | undefined {
  return useContext(DrawerSavedTransactionId);
}

/**
 * Reports whether the drawer-saved transaction is visible in the current
 * screen's list so the floating Saved notice only appears when off-page or on
 * another screen.
 */
export function useReportDrawerSavedVisible(visible: boolean): void {
  const report = useContext(ReportDrawerSavedVisible);
  useLayoutEffect(() => {
    report?.(visible);
    return () => report?.(false);
  }, [report, visible]);
}

interface TransactionDrawerProps {
  children: (openNewTransaction: () => void) => React.ReactNode;
}

/**
 * Desktop shell-level transaction drawer host. Keeps New transaction over the
 * current screen without changing the URL, refreshes reads in place on save,
 * and shows a floating Saved notice when the new row is off-screen.
 */
export function TransactionDrawer({
  children,
}: Readonly<TransactionDrawerProps>) {
  const location = useLocation();
  const { activeView, saved, open, drawer, host } = useEntryDrawer<
    TransactionDrawerView,
    string
  >();
  const [visibleOnScreen, setVisibleOnScreen] = useState(false);

  const openNewTransaction = useCallback<OpenNewTransactionFn>(
    (options) => {
      const captureSearch = captureSearchForLocation({
        pathname: location.pathname,
        searchStr: location.searchStr,
      });
      open({
        kind: "new",
        captureOrigin: {
          pathname: location.pathname,
          search: location.searchStr,
        },
        requestedWalletId: options?.requestedWalletId ?? captureSearch.wallet,
      });
    },
    [location.pathname, location.searchStr, open],
  );

  const openDefaultNewTransaction = useCallback(
    () => openNewTransaction(),
    [openNewTransaction],
  );

  return (
    <OpenNewTransactionDrawer.Provider value={openNewTransaction}>
      <DrawerSavedTransactionId.Provider value={saved ?? undefined}>
        <ReportDrawerSavedVisible.Provider value={setVisibleOnScreen}>
          {children(openDefaultNewTransaction)}
          {saved !== null && !visibleOnScreen && (
            <EntrySavedNotice>
              <span className="font-semibold">Saved.</span>{" "}
              <Link
                to="/transactions/$transactionId"
                params={{ transactionId: saved }}
                className="text-link font-semibold underline underline-offset-4"
              >
                View transaction
              </Link>
            </EntrySavedNotice>
          )}
          <EntryDrawer
            {...drawer}
            title="New transaction"
            viewKey={
              activeView
                ? `${activeView.kind}:${activeView.requestedWalletId ?? ""}`
                : undefined
            }
            loadError="This entry could not load. Try again; nothing has been saved."
          >
            {activeView && (
              <RecordTransaction
                captureOrigin={activeView.captureOrigin}
                requestedWalletId={activeView.requestedWalletId}
                formComponent={TransactionFormDesktop}
                host={host}
              />
            )}
          </EntryDrawer>
        </ReportDrawerSavedVisible.Provider>
      </DrawerSavedTransactionId.Provider>
    </OpenNewTransactionDrawer.Provider>
  );
}
