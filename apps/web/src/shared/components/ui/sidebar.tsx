import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cn } from "cn";
import { PanelLeftIcon } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Button } from "@/shared/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/shared/components/ui/tooltip";

// shadcn's sidebar, cut to the desktop shell's use: it only renders from
// 1024px, where it collapses to icons. Phones keep their own chrome, so the
// mobile sheet, the offcanvas and floating variants, and the parts the shell
// does not use are gone. The device remembers the choice, as it does
// Appearance, in local storage rather than shadcn's cookie. In overlay mode
// the sidebar rests on its icons and expands over the page instead of pushing
// it; that peek is never saved.

const SIDEBAR_STORAGE_KEY = "bookkeeping.sidebar";
const SIDEBAR_KEYBOARD_SHORTCUT = "b";

interface SidebarContextProps {
  state: "expanded" | "collapsed";
  toggleSidebar: () => void;
  overlay: boolean;
  covering: boolean;
  /** Ends an overlay peek; with the sidebar pushing the page it does nothing. */
  closePeek: () => void;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  closeTriggerRef: React.RefObject<HTMLButtonElement | null>;
}

function mergeRefs<T>(...refs: readonly (React.Ref<T> | undefined)[]) {
  return (node: T | null) => {
    for (const ref of refs) {
      if (typeof ref === "function") {
        ref(node);
      } else if (ref) {
        ref.current = node;
      }
    }
  };
}

const SidebarContext = createContext<SidebarContextProps | null>(null);

function useSidebar() {
  const context = useContext(SidebarContext);
  if (!context) {
    throw new Error("useSidebar must be used within a SidebarProvider.");
  }
  return context;
}

/** Open unless this device last left it collapsed. */
function readSidebarOpen() {
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) !== "collapsed";
  } catch {
    return true;
  }
}

function writeSidebarOpen(open: boolean) {
  try {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, open ? "expanded" : "collapsed");
  } catch {
    // Blocked site data: the choice lasts as long as the page.
  }
}

interface SidebarProviderProps extends React.ComponentProps<"div"> {
  /** Rest on the icons and expand over the page, without saving the choice. */
  overlay?: boolean;
}

function SidebarProvider({
  className,
  children,
  overlay = false,
  ...props
}: Readonly<SidebarProviderProps>) {
  const [open, setOpen] = useState(() => !overlay && readSidebarOpen());
  const covering = overlay && open;
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeTriggerRef = useRef<HTMLButtonElement | null>(null);
  const wasCoveringRef = useRef(false);

  // Entering overlay mode starts on the rail; leaving it restores the saved choice.
  useEffect(() => {
    setOpen(!overlay && readSidebarOpen());
  }, [overlay]);

  useEffect(() => {
    if (covering && !wasCoveringRef.current) {
      closeTriggerRef.current?.focus();
    } else if (!covering && wasCoveringRef.current && overlay) {
      triggerRef.current?.focus();
    }
    wasCoveringRef.current = covering;
  }, [covering, overlay]);

  const toggleSidebar = useCallback(() => {
    setOpen((wasOpen) => {
      if (!overlay) {
        writeSidebarOpen(!wasOpen);
      }
      return !wasOpen;
    });
  }, [overlay]);

  const closePeek = useCallback(() => {
    if (overlay) {
      setOpen(false);
    }
  }, [overlay]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.key === SIDEBAR_KEYBOARD_SHORTCUT &&
        (event.metaKey || event.ctrlKey)
      ) {
        event.preventDefault();
        toggleSidebar();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [toggleSidebar]);

  // Escape ends a peek, unless a dialog or menu above it already used the key.
  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.defaultPrevented) {
        closePeek();
      }
    }
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [closePeek]);

  const contextValue = useMemo<SidebarContextProps>(
    () => ({
      state: open ? "expanded" : "collapsed",
      toggleSidebar,
      overlay,
      covering,
      closePeek,
      triggerRef,
      closeTriggerRef,
    }),
    [open, toggleSidebar, overlay, covering, closePeek],
  );

  return (
    <SidebarContext.Provider value={contextValue}>
      <div
        data-slot="sidebar-wrapper"
        className={cn("group/sidebar-wrapper flex min-h-svh w-full", className)}
        {...props}
      >
        {children}
      </div>
    </SidebarContext.Provider>
  );
}

/**
 * Collapses to its icons; the gap beside it keeps the page out from under it.
 * In overlay mode the gap stays at the rail's width, so the expanded panel
 * floats over the page above a scrim, which closes it.
 */
function Sidebar({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) {
  const { state, overlay, closePeek } = useSidebar();
  const covering = overlay && state === "expanded";
  return (
    <div
      className="group peer text-foreground"
      data-state={state}
      data-collapsible={state === "collapsed" ? "icon" : ""}
      data-slot="sidebar"
    >
      <div
        data-slot="sidebar-gap"
        className={cn(
          "relative bg-transparent transition-[width] duration-200 ease-linear motion-reduce:transition-none",
          overlay ? "w-14" : "w-60 group-data-[collapsible=icon]:w-14",
        )}
      />
      {covering && (
        // Above the sticky top bar (z-20) and table header (z-10), below the panel.
        <div
          aria-hidden="true"
          data-slot="sidebar-scrim"
          onClick={closePeek}
          className="fixed inset-0 z-25 bg-[oklch(0.18_0.04_285/18%)] dark:bg-[oklch(0.18_0.04_285/35%)]"
        />
      )}
      <div
        data-slot="sidebar-container"
        className={cn(
          "fixed inset-y-0 left-0 z-10 flex h-svh w-60 border-r transition-[width] duration-200 ease-linear group-data-[collapsible=icon]:w-14 motion-reduce:transition-none",
          // Stays raised while the panel animates closed over the top bar.
          overlay && "z-30",
          covering && "shadow-float",
          className,
        )}
        {...props}
      >
        <div
          data-sidebar="sidebar"
          data-slot="sidebar-inner"
          className="bg-chrome flex size-full flex-col"
        >
          {children}
        </div>
      </div>
    </div>
  );
}

function SidebarTrigger({
  className,
  onClick,
  ref,
  ...props
}: React.ComponentProps<typeof Button>) {
  const { state, toggleSidebar, triggerRef } = useSidebar();
  return (
    <Button
      ref={mergeRefs(triggerRef, ref)}
      data-sidebar="trigger"
      data-slot="sidebar-trigger"
      variant="ghost"
      size="icon"
      aria-label={state === "expanded" ? "Collapse sidebar" : "Expand sidebar"}
      aria-keyshortcuts="Control+B Meta+B"
      className={className}
      onClick={(event) => {
        onClick?.(event);
        toggleSidebar();
      }}
      {...props}
    >
      <PanelLeftIcon aria-hidden="true" strokeWidth={1.75} />
    </Button>
  );
}

/** Collapse trigger rendered inside the expanded overlay sidebar header. */
function SidebarOverlayCloseTrigger({
  className,
  onClick,
  ...props
}: React.ComponentProps<typeof Button>) {
  const { covering, closePeek, closeTriggerRef } = useSidebar();
  if (!covering) {
    return null;
  }
  return (
    <Button
      ref={closeTriggerRef}
      data-sidebar="overlay-close"
      data-slot="sidebar-overlay-close"
      variant="ghost"
      size="icon"
      aria-label="Collapse sidebar"
      aria-keyshortcuts="Control+B Meta+B"
      className={className}
      onClick={(event) => {
        onClick?.(event);
        closePeek();
      }}
      {...props}
    >
      <PanelLeftIcon aria-hidden="true" strokeWidth={1.75} />
    </Button>
  );
}

/** Main shell column; becomes inert while an overlay sidebar covers the page. */
function SidebarInset({
  className,
  ...props
}: Readonly<React.ComponentProps<"div">>) {
  const { covering } = useSidebar();
  return (
    <div
      data-slot="sidebar-inset"
      inert={covering || undefined}
      className={cn("flex min-w-0 flex-1 flex-col", className)}
      {...props}
    />
  );
}

/** A thin edge to click; the trigger is the keyboard's way, so this skips the tab order. */
function SidebarRail({ className, ...props }: React.ComponentProps<"button">) {
  const { toggleSidebar } = useSidebar();
  return (
    <button
      type="button"
      data-sidebar="rail"
      data-slot="sidebar-rail"
      aria-hidden="true"
      tabIndex={-1}
      onClick={toggleSidebar}
      className={cn(
        "hover:after:bg-border absolute inset-y-0 -right-4 z-20 flex w-4 -translate-x-1/2 cursor-w-resize transition-all ease-linear group-data-[state=collapsed]:cursor-e-resize after:absolute after:inset-y-0 after:left-1/2 after:w-0.5",
        className,
      )}
      {...props}
    />
  );
}

function SidebarHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-header"
      data-sidebar="header"
      className={cn("flex flex-col gap-2 p-2", className)}
      {...props}
    />
  );
}

function SidebarContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-content"
      data-sidebar="content"
      className={cn(
        "flex min-h-0 flex-1 flex-col gap-2 overflow-auto group-data-[collapsible=icon]:overflow-hidden",
        className,
      )}
      {...props}
    />
  );
}

function SidebarGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-group"
      data-sidebar="group"
      className={cn("relative flex w-full min-w-0 flex-col p-2", className)}
      {...props}
    />
  );
}

function SidebarGroupLabel({
  className,
  ...props
}: Readonly<React.ComponentProps<"div">>) {
  return (
    <div
      data-slot="sidebar-group-label"
      data-sidebar="group-label"
      className={cn(
        "text-muted-foreground flex h-7 shrink-0 items-center px-3 text-xs font-medium tracking-wide group-data-[collapsible=icon]:hidden",
        className,
      )}
      {...props}
    />
  );
}

function SidebarSeparator({
  className,
  ...props
}: Readonly<React.ComponentProps<"div">>) {
  return (
    <div
      aria-hidden="true"
      data-slot="sidebar-separator"
      data-sidebar="separator"
      className={cn("bg-border mx-3 h-px shrink-0", className)}
      {...props}
    />
  );
}

function SidebarMenu({ className, ...props }: React.ComponentProps<"ul">) {
  return (
    <ul
      data-slot="sidebar-menu"
      data-sidebar="menu"
      className={cn("flex w-full min-w-0 flex-col gap-1", className)}
      {...props}
    />
  );
}

function SidebarMenuItem({ className, ...props }: React.ComponentProps<"li">) {
  return (
    <li
      data-slot="sidebar-menu-item"
      data-sidebar="menu-item"
      className={cn("group/menu-item relative", className)}
      {...props}
    />
  );
}

// The link's own `data-status` marks the current destination with the tonal
// Iris pill, as the old header's nav links did.
const sidebarMenuButtonClass =
  "text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring/45 data-[status=active]:bg-secondary data-[status=active]:text-secondary-foreground flex h-10 w-full items-center gap-3 overflow-hidden rounded-md px-3 text-left text-sm font-semibold outline-none transition-[width,padding,background-color,color] duration-150 group-data-[collapsible=icon]:size-10 group-data-[collapsible=icon]:px-3 focus-visible:ring-[3px] motion-reduce:transition-none [&_svg]:size-4 [&_svg]:shrink-0 [&>span:last-child]:truncate";

interface SidebarMenuButtonProps
  extends useRender.ComponentProps<"button">,
    Omit<React.ComponentProps<"button">, "children"> {
  children?: React.ReactNode;
  /** Named beside the icon when collapsed, where the word is hidden. */
  tooltip: string;
}

function SidebarMenuButton({
  render,
  tooltip,
  className,
  ...props
}: Readonly<SidebarMenuButtonProps>) {
  const { state } = useSidebar();
  const button = useRender({
    defaultTagName: "button",
    props: mergeProps<"button">(
      { className: cn(sidebarMenuButtonClass, className) },
      props,
    ),
    render: <TooltipTrigger render={render} />,
  });

  return (
    <Tooltip>
      {button}
      <TooltipContent
        side="right"
        align="center"
        hidden={state !== "collapsed"}
      >
        {tooltip}
      </TooltipContent>
    </Tooltip>
  );
}

export {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarOverlayCloseTrigger,
  SidebarProvider,
  SidebarRail,
  SidebarSeparator,
  SidebarTrigger,
  useSidebar,
};
