"use client";

import { Dialog } from "@base-ui/react/dialog";
import { ChevronLeft, X } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { cn } from "@/shared/helpers/cn";

interface DrawerPortalProps {
  children: React.ReactNode;
  className?: string;
  /** Where focus lands on close, for a drawer opened without a trigger. */
  finalFocus?: Dialog.Popup.Props["finalFocus"];
  /** Brief horizontal nudge when a dirty scrim click is blocked. */
  nudging?: boolean;
}

/**
 * The desktop right-hand entry drawer surface (ADR 0021): fixed 30rem (480px)
 * width, full 100dvh height flush to the right edge with 24px rounded left
 * corners, float shadow over the scrim, and a 260ms ease-out-expo slide from
 * the right edge. Wrap in a Dialog.Root for focus trapping and Escape/scrim
 * dismissal.
 */
export function DrawerPortal({
  children,
  className,
  finalFocus,
  nudging,
}: Readonly<DrawerPortalProps>) {
  return (
    <Dialog.Portal>
      <Dialog.Backdrop className="fixed inset-0 z-50 bg-[oklch(0.18_0.04_285/45%)] transition-opacity duration-200 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none" />
      <Dialog.Viewport className="fixed inset-0 z-50 flex justify-end">
        <Dialog.Popup
          finalFocus={finalFocus}
          className={cn(
            "bg-card text-card-foreground shadow-float ease-out-expo flex h-dvh w-120 max-w-full flex-col overflow-hidden rounded-l-3xl transition-transform duration-[260ms] outline-none data-ending-style:translate-x-full data-starting-style:translate-x-full motion-reduce:transition-none",
            nudging &&
              "animate-[drawer-nudge_220ms_ease-out] motion-reduce:animate-none",
            className,
          )}
        >
          {children}
        </Dialog.Popup>
      </Dialog.Viewport>
    </Dialog.Portal>
  );
}

interface DrawerHeaderProps {
  children: React.ReactNode;
  /** A caption beneath the title; it becomes the dialog's description. */
  subtitle?: string;
  /** When set, shows a ‹ Back button before the title for in-drawer navigation. */
  onBack?: () => void;
  backLabel?: string;
}

/**
 * A Drawer's pinned header with an optional ‹ Back action and a 44px ✕ close
 * button so dismissal never relies solely on the scrim or Escape.
 */
export function DrawerHeader({
  children,
  subtitle,
  onBack,
  backLabel = "Back",
}: Readonly<DrawerHeaderProps>) {
  return (
    <header className="flex min-h-16 shrink-0 items-center gap-2 border-b py-2.5 pr-3 pl-6">
      {onBack && (
        <Button
          type="button"
          variant="ghost"
          size="icon-touch"
          aria-label={backLabel}
          onClick={onBack}
          className="text-muted-foreground hover:text-foreground -ml-2"
        >
          <ChevronLeft strokeWidth={1.75} className="size-5" />
        </Button>
      )}
      <div className="min-w-0 flex-1">
        <Dialog.Title className="text-lg leading-tight font-bold tracking-tight">
          {children}
        </Dialog.Title>
        {subtitle && (
          <Dialog.Description className="text-muted-foreground truncate text-sm">
            {subtitle}
          </Dialog.Description>
        )}
      </div>
      <Dialog.Close
        aria-label="Close"
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-touch"
            className="text-muted-foreground hover:text-foreground"
          />
        }
      >
        <X strokeWidth={1.75} className="size-5" />
      </Dialog.Close>
    </header>
  );
}
