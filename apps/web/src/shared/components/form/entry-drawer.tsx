import { Dialog } from "@base-ui/react/dialog";
import { useQueryErrorResetBoundary } from "@tanstack/react-query";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { CatchBoundary, useLocation } from "@tanstack/react-router";
import { X } from "lucide-react";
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
import { createPortal } from "react-dom";
import { ErrorNotice } from "@/shared/components/error-notice";
import type { EntryDrawerCoordinator } from "@/shared/components/form/entry-drawer-stack";
import {
  activeDrawerView,
  canGoBackInDrawer,
  closeDrawer,
  completeChildDrawerSave,
  completeDrawerDelete,
  completeDrawerSave,
  createEntryDrawerCoordinator,
  createEntryDrawerState,
  dismissDeletedNotice,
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
import { cn } from "@/shared/helpers/cn";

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

const EntryDrawerCoordinatorContext =
  createContext<EntryDrawerCoordinator | null>(null);
const EntryNoticeSlot = createContext<HTMLElement | null>(null);
const SetEntryNoticeSlot = createContext<
  ((node: HTMLElement | null) => void) | null
>(null);

/** Registers the desktop content-column host element for `EntrySavedNotice`. */
export function useEntryNoticeSlotRef():
  | ((node: HTMLElement | null) => void)
  | null {
  return useContext(SetEntryNoticeSlot);
}

interface EntryDrawerGroupProps {
  children: ReactNode;
}

/**
 * Coordinates sibling entry drawers (such as transaction, wallet, category, and
 * tag drawers) so opening one closes any other that is open and they never
 * stack, and provides the desktop content-column slot for floating notices.
 */
export function EntryDrawerGroup({
  children,
}: Readonly<EntryDrawerGroupProps>) {
  const [coordinator] = useState(createEntryDrawerCoordinator);
  const [noticeSlot, setNoticeSlot] = useState<HTMLElement | null>(null);
  return (
    <EntryDrawerCoordinatorContext.Provider value={coordinator}>
      <EntryNoticeSlot.Provider value={noticeSlot}>
        <SetEntryNoticeSlot.Provider value={setNoticeSlot}>
          {children}
        </SetEntryNoticeSlot.Provider>
      </EntryNoticeSlot.Provider>
    </EntryDrawerCoordinatorContext.Provider>
  );
}

/**
 * State and actions for a desktop right-hand entry drawer with a navigation
 * stack, location-scoped lifecycle, and stale-save guard.
 */
export function useEntryDrawer<T, S = void>() {
  const { href } = useLocation();
  const coordinator = useContext(EntryDrawerCoordinatorContext);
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
    return () => {
      coordinator?.release(close);
    };
  }, [coordinator, close]);

  const open = useCallback(
    (item: T) => {
      coordinator?.activate(close);
      setRawState((current) => openDrawer(current, { item, href }));
    },
    [coordinator, close, href],
  );

  const push = useCallback((item: T) => {
    setRawState((current) => pushDrawerView(current, item));
  }, []);

  const pop = useCallback(() => {
    setRawState((current) => popDrawerView(current));
  }, []);

  const handleClose = useCallback(() => {
    coordinator?.release(close);
    close();
  }, [coordinator, close]);

  const dismissSaved = useCallback(() => {
    setRawState((current) => dismissSavedNotice(current));
  }, []);

  const dismissDeleted = useCallback(() => {
    setRawState((current) => dismissDeletedNotice(current));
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
    dismissDeleted,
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
  /** Where focus lands on close, for a drawer opened without a trigger. */
  finalFocus?: Dialog.Popup.Props["finalFocus"];
  className?: string;
  children: ReactNode;
}

const BLOCKED_DISMISSAL_CUE_MS = 4000;
const DRAWER_NUDGE_MS = 240;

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
  finalFocus,
  className,
  children,
}: Readonly<EntryDrawerProps>) {
  const [showBlockedCue, setShowBlockedCue] = useState(false);
  const [nudging, setNudging] = useState(false);
  const cueTimerRef = useRef<number | null>(null);
  const nudgeTimerRef = useRef<number | null>(null);
  const nudgeFrameRef = useRef<number | null>(null);

  const clearBlockedFeedback = useCallback(() => {
    if (cueTimerRef.current !== null) {
      window.clearTimeout(cueTimerRef.current);
      cueTimerRef.current = null;
    }
    if (nudgeTimerRef.current !== null) {
      window.clearTimeout(nudgeTimerRef.current);
      nudgeTimerRef.current = null;
    }
    if (nudgeFrameRef.current !== null) {
      window.cancelAnimationFrame(nudgeFrameRef.current);
      nudgeFrameRef.current = null;
    }
    setShowBlockedCue(false);
    setNudging(false);
  }, []);

  useEffect(() => {
    if (!open || !dirty) {
      clearBlockedFeedback();
    }
  }, [open, dirty, clearBlockedFeedback]);

  // Clear any prior blocked cue when the active view swaps.
  // biome-ignore lint/correctness/useExhaustiveDependencies: viewKey triggers cue reset on swap
  useEffect(() => {
    clearBlockedFeedback();
  }, [viewKey, clearBlockedFeedback]);

  useEffect(() => clearBlockedFeedback, [clearBlockedFeedback]);

  const triggerBlockedFeedback = useCallback(() => {
    setShowBlockedCue(true);
    if (cueTimerRef.current !== null) {
      window.clearTimeout(cueTimerRef.current);
    }
    cueTimerRef.current = window.setTimeout(() => {
      setShowBlockedCue(false);
      cueTimerRef.current = null;
    }, BLOCKED_DISMISSAL_CUE_MS);

    setNudging(false);
    if (nudgeTimerRef.current !== null) {
      window.clearTimeout(nudgeTimerRef.current);
    }
    if (nudgeFrameRef.current !== null) {
      window.cancelAnimationFrame(nudgeFrameRef.current);
    }
    nudgeFrameRef.current = window.requestAnimationFrame(() => {
      nudgeFrameRef.current = null;
      setNudging(true);
      nudgeTimerRef.current = window.setTimeout(() => {
        setNudging(false);
        nudgeTimerRef.current = null;
      }, DRAWER_NUDGE_MS);
    });
  }, []);

  const handleOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: Dialog.Root.ChangeEventDetails) => {
      if (!nextOpen && dirty && eventDetails.reason === "outside-press") {
        eventDetails.cancel();
        triggerBlockedFeedback();
        return;
      }
      onOpenChange(nextOpen);
    },
    [dirty, onOpenChange, triggerBlockedFeedback],
  );

  // Stable per message: CatchBoundary renders this as a component, so a new function remounts it.
  const errorComponent = useCallback(
    (props: ErrorComponentProps) => (
      <DrawerLoadError {...props} message={loadError} />
    ),
    [loadError],
  );

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <DrawerPortal
        className={className}
        finalFocus={finalFocus}
        nudging={nudging}
      >
        <div className="flex min-h-0 flex-1 flex-col">
          <DrawerHeader
            subtitle={subtitle}
            onBack={canGoBack ? onBack : undefined}
            backLabel={backLabel}
          >
            {title}
          </DrawerHeader>
          {showBlockedCue && (
            <output className="bg-secondary text-secondary-foreground shrink-0 border-b px-6 py-2 text-xs font-medium">
              Unsaved changes — press Escape, Cancel, or ✕ to discard.
            </output>
          )}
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

const DEFAULT_NOTICE_AUTO_DISMISS_MS = 5500;

interface EntrySavedNoticeProps {
  onDismiss: () => void;
  autoDismiss?: boolean;
  autoDismissMs?: number;
  children: ReactNode;
}

/**
 * The floating notice an entry drawer leaves on the screen it closed onto.
 * Actionless notices auto-dismiss after ~5.5 seconds (pausing on hover or
 * focus); notices with a follow-up action stay until dismissed or navigated away.
 */
export function EntrySavedNotice({
  onDismiss,
  autoDismiss = false,
  autoDismissMs = DEFAULT_NOTICE_AUTO_DISMISS_MS,
  children,
}: Readonly<EntrySavedNoticeProps>) {
  const noticeSlot = useContext(EntryNoticeSlot);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const remainingRef = useRef(autoDismissMs);
  const startedAtRef = useRef<number | null>(null);
  const paused = hovered || focused;

  useEffect(() => {
    remainingRef.current = autoDismissMs;
  }, [autoDismissMs]);

  useEffect(() => {
    const node = wrapperRef.current;
    if (!node) {
      return;
    }
    function handleMouseEnter() {
      setHovered(true);
    }
    function handleMouseLeave() {
      setHovered(false);
    }
    function handleFocusIn() {
      setFocused(true);
    }
    function handleFocusOut(event: FocusEvent) {
      if (
        event.relatedTarget instanceof Node &&
        node?.contains(event.relatedTarget)
      ) {
        return;
      }
      setFocused(false);
    }
    node.addEventListener("mouseenter", handleMouseEnter);
    node.addEventListener("mouseleave", handleMouseLeave);
    node.addEventListener("focusin", handleFocusIn);
    node.addEventListener("focusout", handleFocusOut);
    return () => {
      node.removeEventListener("mouseenter", handleMouseEnter);
      node.removeEventListener("mouseleave", handleMouseLeave);
      node.removeEventListener("focusin", handleFocusIn);
      node.removeEventListener("focusout", handleFocusOut);
    };
  }, []);

  useEffect(() => {
    if (!autoDismiss || paused) {
      return;
    }
    startedAtRef.current = Date.now();
    const timer = window.setTimeout(() => {
      startedAtRef.current = null;
      onDismiss();
    }, remainingRef.current);
    return () => {
      window.clearTimeout(timer);
      if (startedAtRef.current !== null) {
        remainingRef.current = Math.max(
          0,
          remainingRef.current - (Date.now() - startedAtRef.current),
        );
        startedAtRef.current = null;
      }
    };
  }, [autoDismiss, paused, onDismiss]);

  const content = (
    <div
      ref={wrapperRef}
      className={cn(
        "pointer-events-auto",
        !noticeSlot && "fixed top-20 right-8 z-40",
      )}
    >
      <SavedNotice className="shadow-float w-max max-w-[min(32rem,calc(100vw-4rem))] items-center">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">{children}</div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Dismiss notice"
            onClick={onDismiss}
            className="text-secondary-foreground/80 hover:text-secondary-foreground hover:bg-secondary-foreground/10 -my-1 -mr-1.5 shrink-0"
          >
            <X aria-hidden="true" strokeWidth={1.75} className="size-4" />
          </Button>
        </div>
      </SavedNotice>
    </div>
  );

  return noticeSlot ? createPortal(content, noticeSlot) : content;
}
