import { formatCalendarDate } from "@bookkeeping/domain/dates";
import { createLink, Link } from "@tanstack/react-router";
import { Fragment, useId } from "react";
import { AppMark } from "@/core/shell/app-mark";
import type { Destination } from "@/core/shell/destinations";
import { DESKTOP_DESTINATION_GROUPS } from "@/core/shell/destinations";
import { NewTransactionLink } from "@/core/shell/new-transaction-link";
import { useIsWide } from "@/core/shell/use-is-wide";
import { useEntryNoticeSlotRef } from "@/shared/components/form/entry-drawer";
import {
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
} from "@/shared/components/ui/sidebar";
import { useToday } from "@/shared/hooks/use-today";

interface WordmarkAnchorProps extends React.ComponentPropsWithRef<"a"> {}

function WordmarkAnchor({
  "aria-current": _current,
  ...props
}: Readonly<WordmarkAnchorProps>) {
  return <a {...props} />;
}

/** The wordmark leads Home but is not a destination, so it is never current. */
const WordmarkLink = createLink(WordmarkAnchor);

/** Leads Home; choosing it ends a peek over the page, as a destination does. */
function SidebarWordmark() {
  const { closePeek } = useSidebar();
  return (
    <WordmarkLink
      to="/"
      onClick={closePeek}
      className="focus-visible:ring-ring/45 flex items-center gap-2.5 rounded-md text-[1.0625rem] font-bold tracking-tight outline-none focus-visible:ring-[3px]"
    >
      <AppMark className="size-8 shrink-0" />
      <span className="group-data-[collapsible=icon]:sr-only">Bookkeeping</span>
    </WordmarkLink>
  );
}

interface SidebarGroupLinksProps {
  label: string;
  destinations: readonly Destination[];
}

function SidebarGroupLinks({
  label,
  destinations,
}: Readonly<SidebarGroupLinksProps>) {
  // Choosing a destination ends a peek over the page.
  const { closePeek } = useSidebar();
  const labelId = useId();
  return (
    <SidebarGroup role="group" aria-labelledby={labelId}>
      <SidebarGroupLabel id={labelId}>{label}</SidebarGroupLabel>
      <SidebarMenu>
        {destinations.map(({ to, label: itemLabel, icon: Icon }) => (
          <SidebarMenuItem key={to}>
            <SidebarMenuButton
              tooltip={itemLabel}
              render={
                <Link
                  to={to}
                  activeOptions={{ exact: to === "/" }}
                  onClick={closePeek}
                />
              }
            >
              <Icon aria-hidden="true" strokeWidth={1.75} />
              <span>{itemLabel}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ))}
      </SidebarMenu>
    </SidebarGroup>
  );
}

interface DesktopShellProps {
  /** The account control the signed-in layout supplies; the shell owns no feature. */
  accountMenu: React.ReactNode;
  captureWallet?: string;
  /** Opens New transaction in place when no per-screen primaryAction replaces it. */
  onOpenNewTransaction?: () => void;
  /**
   * Per-screen primary action replacing the default New transaction button;
   * null shows none.
   */
  primaryAction?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * The signed-in app from 1024px: a sidebar that collapses to its icons, and a
 * top bar with today's date, the screen's primary action and the account
 * control. Below 1024px the tab bar and title bar take over. Screens keep
 * their own `main`, so the content column here is a plain wrapper.
 */
export function DesktopShell({
  accountMenu,
  captureWallet,
  onOpenNewTransaction,
  primaryAction,
  children,
}: Readonly<DesktopShellProps>) {
  const today = useToday();
  const wide = useIsWide();
  const noticeSlotRef = useEntryNoticeSlotRef();
  return (
    <SidebarProvider overlay={!wide}>
      <Sidebar data-shell="sidebar">
        <SidebarHeader className="h-16 flex-row items-center justify-between px-3">
          <SidebarWordmark />
          <SidebarOverlayCloseTrigger />
        </SidebarHeader>
        <SidebarContent>
          <nav aria-label="Primary">
            {DESKTOP_DESTINATION_GROUPS.map((group, index) => (
              <Fragment key={group.label}>
                {index > 0 && (
                  <SidebarSeparator className="hidden group-data-[collapsible=icon]:block" />
                )}
                <SidebarGroupLinks
                  label={group.label}
                  destinations={group.destinations}
                />
              </Fragment>
            ))}
          </nav>
        </SidebarContent>
        <SidebarRail />
      </Sidebar>
      <SidebarInset>
        {/*
         * The trigger keeps the window's left edge; the rest lines up with
         * the 96rem content column inside its 32px gutters, and clears the
         * trigger when the column is wider than the window.
         */}
        <header
          data-shell="header"
          className="bg-chrome/90 sticky top-0 z-20 flex h-16 items-center gap-3 border-b pr-[max(2rem,calc((100%-96rem)/2+2rem))] pl-[max(4.5rem,calc((100%-96rem)/2+2rem))] backdrop-blur-md"
        >
          <SidebarTrigger className="absolute top-1/2 left-4 -translate-y-1/2" />
          <p className="text-muted-foreground text-sm font-medium">
            Today · {formatCalendarDate(today)}
          </p>
          <div className="ml-auto flex items-center gap-2">
            {primaryAction === undefined ? (
              <NewTransactionLink
                wallet={captureWallet}
                onOpen={onOpenNewTransaction}
              />
            ) : (
              primaryAction
            )}
            {accountMenu}
          </div>
        </header>
        <div
          ref={noticeSlotRef}
          data-slot="entry-notice-host"
          className="pointer-events-none sticky top-20 z-40 mx-auto flex h-0 w-full max-w-384 items-start justify-end overflow-visible px-8"
        />
        {children}
      </SidebarInset>
    </SidebarProvider>
  );
}
