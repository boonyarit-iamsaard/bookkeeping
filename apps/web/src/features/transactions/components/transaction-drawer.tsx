import type { TransactionType } from "@bookkeeping/domain/transactions";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useLocation } from "@tanstack/react-router";
import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import { refreshAfterWrite } from "@/core/query/refresh-after-write";
import type { CaptureOrigin } from "@/features/transactions/capture-origin";
import {
  captureSearchForLocation,
  fallbackCaptureOrigin,
} from "@/features/transactions/capture-origin";
import {
  EditTransaction,
  editTransactionTitle,
} from "@/features/transactions/components/edit-transaction";
import { RecordRefund } from "@/features/transactions/components/record-refund";
import { RecordTransaction } from "@/features/transactions/components/record-transaction";
import { TransactionDeletedNotice } from "@/features/transactions/components/transaction-deleted-notice";
import type { SavedDrawerTransaction } from "@/features/transactions/hooks/use-transaction-entry-form";
import { TransactionFormDesktop } from "@/features/transactions/screens/transaction-form.desktop";
import {
  EntryDrawer,
  EntrySavedNotice,
  useEntryDrawer,
} from "@/shared/components/form/entry-drawer";
import { openInPlace } from "@/shared/helpers/plain-click";

type TransactionDrawerView =
  | {
      kind: "new";
      captureOrigin: CaptureOrigin;
      requestedWalletId?: string;
    }
  | {
      kind: "correct";
      transactionId: string;
      transactionType: TransactionType;
    }
  | {
      kind: "refund";
      expenseId: string;
    };

interface OpenNewTransactionOptions {
  requestedWalletId?: string;
}

interface OpenCorrectionOptions {
  transactionId: string;
  transactionType: TransactionType;
}

interface OpenRefundOptions {
  expenseId: string;
}

type OpenNewTransactionFn = (options?: OpenNewTransactionOptions) => void;
type OpenCorrectionFn = (options: OpenCorrectionOptions) => void;
type OpenRefundFn = (options: OpenRefundOptions) => void;

interface InDrawerTransactionNavigation {
  openCorrection: OpenCorrectionFn;
  openRefund: OpenRefundFn;
}

const OpenNewTransactionDrawer = createContext<OpenNewTransactionFn | null>(
  null,
);
const OpenCorrectionDrawer = createContext<OpenCorrectionFn | null>(null);
const OpenRefundDrawer = createContext<OpenRefundFn | null>(null);
const InDrawerNavigation = createContext<InDrawerTransactionNavigation | null>(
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

/**
 * Opens a transaction's Correction in the desktop right-hand drawer, or
 * returns null below 1024px so table rows fall back to route navigation.
 */
export function useOpenCorrectionDrawer(): OpenCorrectionFn | null {
  return useContext(OpenCorrectionDrawer);
}

/**
 * Opens Record refund in the desktop right-hand drawer, or returns null
 * below 1024px so row menus fall back to route navigation.
 */
export function useOpenRefundDrawer(): OpenRefundFn | null {
  return useContext(OpenRefundDrawer);
}

/**
 * Navigation inside an open TransactionDrawer (pushes linked views onto the
 * drawer stack instead of replacing it), or null outside the drawer.
 */
export function useInDrawerTransactionNavigation(): InDrawerTransactionNavigation | null {
  return useContext(InDrawerNavigation);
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
export function useReportDrawerSavedVisible({
  visible,
}: Readonly<{ visible: boolean }>): void {
  const report = useContext(ReportDrawerSavedVisible);
  useLayoutEffect(() => {
    report?.(visible);
    return () => report?.(false);
  }, [report, visible]);
}

interface UseDrawerSavedListHighlightOptions {
  rows: readonly { id: string }[];
  pending: boolean;
  pastLastPage: boolean;
  routeSavedId?: string;
}

/**
 * Reports whether the drawer-saved transaction is visible in the current list
 * and returns the effective `savedId` to highlight in the table.
 */
export function useDrawerSavedListHighlight({
  rows,
  pending,
  pastLastPage,
  routeSavedId,
}: Readonly<UseDrawerSavedListHighlightOptions>): string | undefined {
  const drawerSavedId = useDrawerSavedTransactionId();
  useReportDrawerSavedVisible({
    visible: Boolean(
      drawerSavedId &&
        !pending &&
        !pastLastPage &&
        rows.some((row) => row.id === drawerSavedId),
    ),
  });
  return drawerSavedId ?? routeSavedId;
}

function drawerTitle(view: TransactionDrawerView | null): string {
  if (!view) {
    return "New transaction";
  }
  switch (view.kind) {
    case "new":
      return "New transaction";
    case "correct":
      return editTransactionTitle(view.transactionType);
    case "refund":
      return "Record refund";
  }
}

function drawerViewKey(
  view: TransactionDrawerView | null,
  generation: number,
): string | undefined {
  if (!view) {
    return undefined;
  }
  switch (view.kind) {
    case "new":
      return `new:${view.requestedWalletId ?? ""}:${generation}`;
    case "correct":
      return `correct:${view.transactionId}:${generation}`;
    case "refund":
      return `refund:${view.expenseId}:${generation}`;
  }
}

interface TransactionDrawerProps {
  children: React.ReactNode;
}

/**
 * Desktop shell-level transaction drawer host. Keeps New transaction,
 * Correction, and Record refund over the current screen without changing the
 * URL, supports in-drawer ‹ Back navigation between linked entries, refreshes
 * reads in place on save or delete, and shows floating notices when needed.
 */
export function TransactionDrawer({
  children,
}: Readonly<TransactionDrawerProps>) {
  const location = useLocation();
  const queryClient = useQueryClient();
  const {
    activeView,
    generation,
    saved,
    deleted,
    open,
    push,
    pop,
    dismissSaved,
    dismissDeleted,
    drawer,
    host,
  } = useEntryDrawer<TransactionDrawerView, SavedDrawerTransaction>();
  const [visibleOnScreen, setVisibleOnScreen] = useState(false);

  const openNewTransaction = useCallback<OpenNewTransactionFn>(
    (options) => {
      const captureSearch = captureSearchForLocation({
        pathname: location.pathname,
        searchStr: location.searchStr,
      });
      open({
        kind: "new",
        captureOrigin: fallbackCaptureOrigin("desktop"),
        requestedWalletId: options?.requestedWalletId ?? captureSearch.wallet,
      });
    },
    [location.pathname, location.searchStr, open],
  );

  const openCorrection = useCallback<OpenCorrectionFn>(
    ({ transactionId, transactionType }) => {
      open({ kind: "correct", transactionId, transactionType });
    },
    [open],
  );

  const openRefund = useCallback<OpenRefundFn>(
    ({ expenseId }) => {
      open({ kind: "refund", expenseId });
    },
    [open],
  );

  const pushCorrection = useCallback<OpenCorrectionFn>(
    ({ transactionId, transactionType }) => {
      push({ kind: "correct", transactionId, transactionType });
    },
    [push],
  );

  const pushRefund = useCallback<OpenRefundFn>(
    ({ expenseId }) => {
      push({ kind: "refund", expenseId });
    },
    [push],
  );

  const handleBack = useCallback(() => {
    pop();
    void refreshAfterWrite(queryClient);
  }, [pop, queryClient]);

  const inDrawerNav = useMemo<InDrawerTransactionNavigation>(
    () => ({ openCorrection: pushCorrection, openRefund: pushRefund }),
    [pushCorrection, pushRefund],
  );

  return (
    <OpenNewTransactionDrawer.Provider value={openNewTransaction}>
      <OpenCorrectionDrawer.Provider value={openCorrection}>
        <OpenRefundDrawer.Provider value={openRefund}>
          <DrawerSavedTransactionId.Provider value={saved?.id}>
            <ReportDrawerSavedVisible.Provider value={setVisibleOnScreen}>
              {children}
              {saved !== null && !visibleOnScreen && (
                <EntrySavedNotice
                  key={`saved:${generation}`}
                  onDismiss={dismissSaved}
                >
                  <span className="font-semibold">Saved.</span>{" "}
                  <Link
                    to="/transactions/$transactionId"
                    params={{ transactionId: saved.id }}
                    onClick={openInPlace(() =>
                      openCorrection({
                        transactionId: saved.id,
                        transactionType: saved.type,
                      }),
                    )}
                    className="text-link font-semibold underline underline-offset-4"
                  >
                    View transaction
                  </Link>
                </EntrySavedNotice>
              )}
              {deleted && !deleted.inDrawer && (
                <EntrySavedNotice
                  key={`deleted:${generation}`}
                  autoDismiss
                  onDismiss={dismissDeleted}
                >
                  <span className="font-semibold">Transaction deleted.</span> It
                  no longer counts toward any wallet balance.
                </EntrySavedNotice>
              )}
              <EntryDrawer
                {...drawer}
                onBack={handleBack}
                title={drawerTitle(activeView)}
                viewKey={drawerViewKey(activeView, generation)}
                notice={
                  deleted?.inDrawer ? <TransactionDeletedNotice /> : undefined
                }
                loadError="This entry could not load. Try again; nothing has been saved."
              >
                {activeView && (
                  <InDrawerNavigation.Provider value={inDrawerNav}>
                    <div
                      key={generation}
                      className="flex min-h-0 flex-1 flex-col"
                    >
                      {activeView.kind === "new" && (
                        <RecordTransaction
                          captureOrigin={activeView.captureOrigin}
                          requestedWalletId={activeView.requestedWalletId}
                          formComponent={TransactionFormDesktop}
                          host={host}
                        />
                      )}
                      {activeView.kind === "correct" && (
                        <EditTransaction
                          transactionId={activeView.transactionId}
                          formComponent={TransactionFormDesktop}
                          host={host}
                        />
                      )}
                      {activeView.kind === "refund" && (
                        <RecordRefund
                          expenseId={activeView.expenseId}
                          formComponent={TransactionFormDesktop}
                          host={host}
                        />
                      )}
                    </div>
                  </InDrawerNavigation.Provider>
                )}
              </EntryDrawer>
            </ReportDrawerSavedVisible.Provider>
          </DrawerSavedTransactionId.Provider>
        </OpenRefundDrawer.Provider>
      </OpenCorrectionDrawer.Provider>
    </OpenNewTransactionDrawer.Provider>
  );
}
