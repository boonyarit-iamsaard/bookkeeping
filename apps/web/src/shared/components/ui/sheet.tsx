"use client";

import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { cn } from "@/shared/helpers/cn";

interface SheetPortalProps {
  children: React.ReactNode;
  className?: string;
  /** Where focus lands on close, for a sheet opened without a trigger. */
  finalFocus?: Dialog.Popup.Props["finalFocus"];
}

/**
 * The one panel shape the app uses for a task inside a task: a bottom
 * sheet on phone, a centred content-height dialog from 640px. Wrap it in a
 * Dialog.Root or an AlertDialog.Root, which traps focus, closes on Escape
 * and returns focus to the trigger; the popup caps itself at 85% of the
 * viewport and clips its own scroll area.
 */
export function SheetPortal({
  children,
  className,
  finalFocus,
}: Readonly<SheetPortalProps>) {
  return (
    <Dialog.Portal>
      <Dialog.Backdrop className="fixed inset-0 z-50 bg-[oklch(0.18_0.04_285/45%)] transition-opacity duration-200 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none" />
      <Dialog.Viewport className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
        <Dialog.Popup
          finalFocus={finalFocus}
          className={cn(
            // On phone a solid Card-coloured shadow 2rem beneath it fills
            // the gap the spring's settle would otherwise lift.
            "bg-card text-card-foreground shadow-float flex max-h-[85dvh] w-full flex-col overflow-hidden pb-[env(safe-area-inset-bottom)] outline-none max-sm:shadow-[var(--shadow-float),0_2rem_0_var(--card)]",
            "ease-spring rounded-t-3xl transition-transform duration-400 data-ending-style:translate-y-full data-ending-style:duration-200 data-ending-style:ease-[cubic-bezier(0.4,0,1,1)] data-starting-style:translate-y-full motion-reduce:transition-none",
            "sm:ease-out-expo sm:max-w-md sm:rounded-3xl sm:pb-0 sm:transition-opacity sm:duration-[260ms] sm:data-ending-style:translate-y-0 sm:data-ending-style:opacity-0 sm:data-starting-style:translate-y-0 sm:data-starting-style:opacity-0",
            className,
          )}
        >
          {children}
        </Dialog.Popup>
      </Dialog.Viewport>
    </Dialog.Portal>
  );
}

interface SheetHeaderProps {
  children: React.ReactNode;
  /** A caption beneath the title; it becomes the dialog's description. */
  subtitle?: string;
  /** A sheet-specific action before the title, such as a nested-view back. */
  leadingAction?: React.ReactNode;
}

/**
 * A Dialog sheet's title with a 44px ✕ beside it, so dismissal never relies
 * on the scrim or Escape. An alert has no ✕: it is answered, not dismissed.
 */
export function SheetHeader({
  children,
  subtitle,
  leadingAction,
}: Readonly<SheetHeaderProps>) {
  return (
    <header className="flex min-h-16 shrink-0 items-center gap-2 pt-3 pr-3 pb-2 pl-5 sm:pl-6">
      {leadingAction}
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
