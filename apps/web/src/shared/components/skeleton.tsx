import { cn } from "@/shared/helpers/cn";

interface SkeletonProps {
  className?: string;
}

/**
 * A neutral block standing in for content while it loads. It never holds a
 * figure that could pass for money, and it stays still: loading is not a
 * motion moment.
 */
export function Skeleton({ className }: Readonly<SkeletonProps>) {
  return <div className={cn("bg-muted rounded-md", className)} />;
}

/** A transaction or wallet row in waiting: tile, two lines, a figure. */
export function RowSkeleton() {
  return (
    <div className="flex min-h-16 items-center gap-3.5 px-4 py-3">
      <Skeleton className="size-11 shrink-0 rounded-lg" />
      <div className="flex flex-1 flex-col gap-2">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-3 w-20" />
      </div>
      <Skeleton className="h-4 w-20" />
    </div>
  );
}

const ROW_KEYS = ["first", "second", "third", "fourth", "fifth"];

interface TableCardSkeletonProps {
  /** How many rows, up to five. */
  rows?: number;
  className?: string;
}

/** A table's card in waiting: a heading bar, then rows. It holds no figure. */
export function TableCardSkeleton({
  rows = 3,
  className,
}: Readonly<TableCardSkeletonProps>) {
  return (
    <div
      className={cn(
        "bg-card shadow-card flex flex-col gap-4 rounded-2xl p-6",
        className,
      )}
    >
      <Skeleton className="h-6 w-40" />
      {ROW_KEYS.slice(0, rows).map((key) => (
        <Skeleton key={key} className="h-10" />
      ))}
    </div>
  );
}

interface HeroSkeletonProps {
  /** Width classes for the caption bar under the figure. */
  captionClassName?: string;
  /** Matches `DisplayFigure`'s compact strip card. */
  compact?: boolean;
}

/**
 * The hero card in waiting. It is the hero's own Midnight card, so the
 * screen does not change color when the figure arrives; its blocks wear a
 * faint hero tint.
 */
export function HeroSkeleton({
  captionClassName = "w-28",
  compact = false,
}: Readonly<HeroSkeletonProps>) {
  return (
    <div
      className={cn(
        "bg-hero shadow-hero flex flex-col gap-3",
        compact
          ? "rounded-2xl p-5"
          : "min-h-44 rounded-3xl p-5 pt-6 sm:min-h-48 sm:p-7",
      )}
    >
      <Skeleton className="bg-hero-foreground/12 h-4 w-24" />
      <Skeleton
        className={cn(
          "bg-hero-foreground/12 mt-auto max-w-full",
          compact ? "h-7 w-36" : "h-9 w-52 sm:h-12 sm:w-72",
        )}
      />
      <Skeleton className={cn("bg-hero-foreground/12 h-4", captionClassName)} />
    </div>
  );
}
