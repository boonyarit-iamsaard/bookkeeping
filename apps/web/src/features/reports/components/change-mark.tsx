import { Equal } from "lucide-react";
import type { FigureChange } from "@/features/reports/figure-change";
import { Money } from "@/shared/components/money";

const CHANGE_ARROWS = {
  up: { glyph: "↑", label: "up" },
  down: { glyph: "↓", label: "down" },
} as const;

interface ChangeMarkProps {
  change: FigureChange;
  /** The comparison period's name, read as "from 1–13 Nov" or "Same as Sep". */
  since?: string;
}

/**
 * The change's direction mark and unsigned size: an arrow named "up" or
 * "down" for screen readers, or the equal mark and "Same" when nothing moved.
 * It is in ink, never red or green, since a rise is good for Income and bad
 * for Net expenses.
 */
export function ChangeMark({ change, since }: Readonly<ChangeMarkProps>) {
  if (change.direction === "same") {
    return (
      <>
        <Equal
          aria-hidden="true"
          strokeWidth={2.25}
          className="size-3.5 shrink-0"
        />
        <span>Same{since && ` as ${since}`}</span>
      </>
    );
  }
  const arrow = CHANGE_ARROWS[change.direction];
  return (
    <span>
      <span className="whitespace-nowrap">
        <span role="img" aria-label={arrow.label}>
          {arrow.glyph}
        </span>{" "}
        <Money amount={change.amount} />
      </span>
      {since && (
        <>
          {" "}
          <span className="whitespace-nowrap">from {since}</span>
        </>
      )}
    </span>
  );
}
