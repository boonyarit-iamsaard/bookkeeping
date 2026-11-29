import { useId } from "react";
import type { ApiMoney } from "@/core/api/money";
import { Money } from "@/shared/components/money";
import { Skeleton } from "@/shared/components/skeleton";

export interface SummaryStripItem {
  id: string;
  label: string;
  amount: ApiMoney | null;
  caption: string | null;
}

interface SummaryStripProps {
  items: readonly SummaryStripItem[];
}

const SKELETON_KEYS = ["first", "second", "third"] as const;

interface SummaryCardProps {
  item: SummaryStripItem;
}

function SummaryCard({ item }: Readonly<SummaryCardProps>) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className="bg-card shadow-card @container flex flex-col rounded-2xl px-5 py-4"
    >
      <h2 id={headingId} className="text-muted-foreground text-sm font-medium">
        {item.label}
      </h2>
      <p className="mt-2 text-lg leading-tight font-bold tracking-[-0.02em] wrap-break-word @[12rem]:text-2xl">
        {item.amount ? (
          <Money amount={item.amount} className="font-bold" />
        ) : (
          <span className="money">—</span>
        )}
      </p>
      <p className="text-muted-foreground mt-1 text-sm tabular-nums">
        {item.caption ?? "—"}
      </p>
    </section>
  );
}

/** Three equal-width neutral summary cards above a desktop data table. */
export function SummaryStrip({ items }: Readonly<SummaryStripProps>) {
  return (
    <div className="grid grid-cols-3 gap-4">
      {items.map((item) => (
        <SummaryCard key={item.id} item={item} />
      ))}
    </div>
  );
}

/** Loading placeholder for `SummaryStrip`; never renders `฿` or sample figures. */
export function SummaryStripSkeleton() {
  return (
    <div className="grid grid-cols-3 gap-4">
      {SKELETON_KEYS.map((key) => (
        <div
          key={key}
          className="bg-card shadow-card flex flex-col rounded-2xl px-5 py-4"
        >
          <Skeleton className="h-4 w-24" />
          <Skeleton className="mt-2.5 h-7 w-32 max-w-full" />
          <Skeleton className="mt-1.5 h-4 w-20" />
        </div>
      ))}
    </div>
  );
}
