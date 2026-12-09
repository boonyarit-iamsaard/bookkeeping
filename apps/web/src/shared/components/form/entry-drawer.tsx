import { Dialog } from "@base-ui/react/dialog";
import { useQueryErrorResetBoundary } from "@tanstack/react-query";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { CatchBoundary, useLocation } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  createContext,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ErrorNotice } from "@/shared/components/error-notice";
import {
  activeDrawerView,
  canGoBackInDrawer,
  closeDrawer,
  completeChildDrawerSave,
  completeDrawerDelete,
  completeDrawerSave,
  createEntryDrawerState,
  dismissSavedNotice,
  isDrawerOpen,
  openDrawer,
  popDrawerView,
  pushDrawerView,
  setDrawerDirty,
  syncDrawerLocation,
} from "@/shared/components/form/entry-drawer-stack";
import { SavedNotice } from "@/shared/components/saved-notice";
import { Skeleton } from "@/shared/components/skeleton";
import { Button } from "@/shared/components/ui/button";
import { DrawerHeader, DrawerPortal } from "@/shared/components/ui/drawer";

/**
 * The single-column 30rem (480px) desktop entry column, shared by direct-URL
 * pages and their loading skeletons.
 */
export const DESKTOP_ENTRY_COLUMN =
  "mx-auto flex w-full max-w-120 flex-col gap-6 sm:gap-8";

/** How an entry form hands its outcome to the drawer hosting it. */
export interface EntryDrawerHost<S = void> {
  /** The active entry was saved and its reads are refreshed; S is the saved value. */
  onSaved: (detail: S) => void;
  /** Whether the person has changed a field since the active view opened. */
  onDirtyChange: (dirty: boolean) => void;
  /** The active entry was deleted and its reads are refreshed. */
  onDeleted?: () => void;
}

const ActiveDrawerClose = createContext<React.RefObject<
  (() => void) | null
> | null>(null);

interface EntryDrawerGroupProps {
  children: ReactNode;
}

/**
 * Coordinates sibling entry drawers (such as transaction and wallet drawers)
 * so opening one closes any other that is open and they never stack.
 */
export function EntryDrawerGroup({
  children,
}: Readonly<EntryDrawerGroupProps>) {
  const activeClose = useRef<(() => void) | null>(null);
  return (
    <ActiveDrawerClose.Provider value={activeClose}>
      {children}
    </ActiveDrawerClose.Provider>
  );
}

/**
 * State and actions for a desktop right-hand entry drawer with a navigation
 * stack, location-scoped lifecycle, and stale-save guard.
 */
export function useEntryDrawer<T, S = void>() {
  const { href } = useLocation();
  const activeClose = useContext(ActiveDrawerClose);
  const [rawState, setRawState] = useState(() =>
    createEntryDrawerState<T, S>(),
  );
  const state = syncDrawerLocation(rawState, href);
  if (state !== rawState) {
    setRawState(state);
  }

  const generationRef = useRef(state.generation);
  generationRef.current = state.generation;

  const close = useCallback(() => {
    setRawState((current) => closeDrawer(current));
  }, []);

  useEffect(() => {
    if (!activeClose) {
      return;
    }
    return () => {
      if (activeClose.current === close) {
        activeClose.current = null;
      }
    };
  }, [activeClose, close]);

  const open = useCallback(
    (item: T) => {
      if (activeClose && activeClose.current !== close) {
        activeClose.current?.();
        activeClose.current = close;
      }
      setRawState((current) => openDrawer(current, { item, href }));
    },
    [activeClose, close, href],
  );

  const push = useCallback((item: T) => {
    setRawState((current) => pushDrawerView(current, item));
  }, []);

  const pop = useCallback(() => {
    setRawState((current) => popDrawerView(current));
  }, []);

  const handleClose = useCallback(() => {
    if (activeClose?.current === close) {
      activeClose.current = null;
    }
    close();
  }, [activeClose, close]);

  const dismissSaved = useCallback(() => {
    setRawState((current) => dismissSavedNotice(current));
  }, []);

  const onDirtyChange = useCallback((dirty: boolean) => {
    setRawState((current) => setDrawerDirty(current, { dirty }));
  }, []);

  const onSaved = useCallback(
    (detail: S) => {
      const generation = generationRef.current;
      setRawState((current) =>
        canGoBackInDrawer(current)
          ? completeChildDrawerSave(current, { generation })
          : completeDrawerSave(current, { generation, detail, href }),
      );
    },
    [href],
  );

  const onDeleted = useCallback(() => {
    const generation = generationRef.current;
    setRawState((current) =>
      completeDrawerDelete(current, { generation, href }),
    );
  }, [href]);

  const host = useMemo<EntryDrawerHost<S>>(
    () => ({ onSaved, onDirtyChange, onDeleted }),
    [onSaved, onDirtyChange, onDeleted],
  );

  const onOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        handleClose();
      }
    },
    [handleClose],
  );

  return {
    activeView: activeDrawerView(state),
    canGoBack: canGoBackInDrawer(state),
    generation: state.generation,
    saved: state.saved?.detail ?? null,
    deleted: state.deleted,
    open,
    push,
    pop,
    close: handleClose,
    dismissSaved,
    drawer: {
      open: isDrawerOpen(state),
      onOpenChange,
      dirty: state.dirty,
      canGoBack: canGoBackInDrawer(state),
      onBack: pop,
    },
    host,
  };
}

/** The drawer body while its reads load: busy, and without sample money. */
function DrawerLoading() {
  return (
    <output
      aria-busy="true"
      aria-label="Loading"
      className="flex flex-1 flex-col gap-6 px-6 py-6"
    >
      <Skeleton className="h-12 rounded-lg" />
      <Skeleton className="h-10 rounded-lg" />
      <Skeleton className="h-10 rounded-lg" />
      <Skeleton className="h-10 rounded-lg" />
    </output>
  );
}

interface DrawerLoadErrorProps extends ErrorComponentProps {
  message: ReactNode;
}

/** A failed load stays inside the drawer, so the screen behind keeps its place. */
function DrawerLoadError({ reset, message }: Readonly<DrawerLoadErrorProps>) {
  const { reset: resetQueries } = useQueryErrorResetBoundary();
  return (
    <div className="flex flex-1 flex-col items-start gap-4 px-6 py-6">
      <ErrorNotice>{message}</ErrorNotice>
      <Button
        size="lg"
        onClick={() => {
          resetQueries();
          reset();
        }}
      >
        Try again
      </Button>
    </div>
  );
}

interface EntryDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string;
  /** A changed form ignores scrim clicks; ✕, Cancel, and Escape still close it. */
  dirty: boolean;
  canGoBack?: boolean;
  onBack?: () => void;
  backLabel?: string;
  /** Changes when the active view changes so a load error resets on swap. */
  viewKey?: string;
  /** Optional status notice shown inside the drawer above the body. */
  notice?: ReactNode;
  /** What a failed load says, with nothing saved yet. */
  loadError: ReactNode;
  className?: string;
  children: ReactNode;
}

/**
 * Reusable desktop right-hand entry drawer: pinned header (optional ‹ Back and
 * ✕), independently scrolling body, and pinned footer supplied by the form.
 */
export function EntryDrawer({
  open,
  onOpenChange,
  title,
  subtitle,
  dirty,
  canGoBack,
  onBack,
  backLabel,
  viewKey,
  notice,
  loadError,
  className,
  children,
}: Readonly<EntryDrawerProps>) {
  // Stable per message: CatchBoundary renders this as a component, so a new function remounts it.
  const errorComponent = useCallback(
    (props: ErrorComponentProps) => (
      <DrawerLoadError {...props} message={loadError} />
    ),
    [loadError],
  );

  return (
    <Dialog.Root
      open={open}
      onOpenChange={onOpenChange}
      disablePointerDismissal={dirty}
    >
      <DrawerPortal className={className}>
        <div className="flex min-h-0 flex-1 flex-col">
          <DrawerHeader
            subtitle={subtitle}
            onBack={canGoBack ? onBack : undefined}
            backLabel={backLabel}
          >
            {title}
          </DrawerHeader>
          {notice && <div className="shrink-0 px-6 pt-4">{notice}</div>}
          <CatchBoundary
            getResetKey={() => `${open}:${viewKey ?? ""}`}
            errorComponent={errorComponent}
          >
            <Suspense fallback={<DrawerLoading />}>{children}</Suspense>
          </CatchBoundary>
        </div>
      </DrawerPortal>
    </Dialog.Root>
  );
}

interface EntrySavedNoticeProps {
  children: ReactNode;
}

/** The floating notice an entry drawer leaves on the screen it closed onto. */
export function EntrySavedNotice({
  children,
}: Readonly<EntrySavedNoticeProps>) {
  return (
    <SavedNotice className="shadow-float fixed bottom-6 left-1/2 z-40 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2">
      {children}
    </SavedNotice>
  );
}
