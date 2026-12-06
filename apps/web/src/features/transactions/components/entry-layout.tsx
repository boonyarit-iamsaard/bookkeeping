import type { TransactionType } from "@bookkeeping/domain/transactions";
import type { ReactNode } from "react";
import { cn } from "@/shared/helpers/cn";

/** The desktop entry's two columns: a bounded workspace beside a fixed-width rail. */
export const ENTRY_GRID_CLASS =
  "grid grid-cols-[minmax(0,1fr)_20rem] items-start gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]";

/** The white card the fields, and the footer under them, sit on. */
export const ENTRY_CARD_CLASS = "bg-card shadow-card rounded-2xl px-6";

/** Where the rail sticks under the top bar. */
export const ENTRY_RAIL_CLASS =
  "sticky top-24 max-h-[calc(100dvh-7rem)] min-w-0";

interface EntrySectionProps {
  title: string;
  children: ReactNode;
}

/** One compact titled group of fields, keeping visual order aligned with entry order. */
export function EntrySection({ title, children }: Readonly<EntrySectionProps>) {
  return (
    // Unnamed on purpose: a section named "Amount and wallet" would answer to the Amount label too.
    <section className="flex flex-col gap-4 border-t py-5 first:border-t-0">
      <h2 className="text-foreground text-base font-semibold">{title}</h2>
      <div className="grid grid-cols-1 items-start gap-5 *:min-w-0">
        {children}
      </div>
    </section>
  );
}

interface EntryRailProps {
  /** The region's name. */
  label: string;
  /** The screen's main action, at the rail's foot. */
  actions: ReactNode;
  className?: string;
  children: ReactNode;
}

/** The desktop entry's sticky rail: a named region whose foot holds the main action. */
export function EntryRail({
  label,
  actions,
  className,
  children,
}: Readonly<EntryRailProps>) {
  return (
    <section
      aria-label={label}
      className={cn(
        "bg-card shadow-card flex flex-col overflow-hidden rounded-2xl",
        className,
      )}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-6">
        {children}
      </div>
      <div className="flex shrink-0 flex-col gap-2 border-t p-6 pt-5">
        {actions}
      </div>
    </section>
  );
}

export function amountSectionTitle(type: TransactionType): string {
  return type === "transfer" ? "Amount and wallets" : "Amount and wallet";
}

/** A refund’s tags are its expense’s, so with none its section promises no tags. */
export function categorySectionTitle(
  type: TransactionType,
  tagCount: number,
): string {
  return type === "refund" && tagCount === 0 ? "Category" : "Category and tags";
}
