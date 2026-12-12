import type { ApiMoney } from "@/core/api/money";
import { Money } from "@/shared/components/money";
import { cn } from "@/shared/helpers/cn";
import { morphProps } from "@/shared/helpers/morph";

interface DisplayFigureProps {
  amount: ApiMoney;
  /** Shows the figure as an outflow with a true minus. */
  outflow?: boolean;
  /** Names the figure; it is the card's label and the region's name. */
  heading: string;
  headingId: string;
  /** The Caption beneath, saying what the figure covers. */
  caption: React.ReactNode;
  /** Secondary facts beneath the caption, when needed. */
  children?: React.ReactNode;
  /** Shared with the card that opens this screen, which grows into the hero. */
  morphName?: string;
  /** A desktop strip's card: less padding and a figure sized to a quarter of the row. */
  compact?: boolean;
}

/**
 * The app icon's bowl and coin, large and faint off the card's corner: the
 * hero's one ornament, and the mark's motif rather than a stock flourish.
 */
interface HeroCoinProps {
  /** Its size and offset off the card's corner. */
  className: string;
}

function HeroCoin({ className }: Readonly<HeroCoinProps>) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 240 240"
      fill="none"
      className={cn("pointer-events-none absolute -z-10", className)}
    >
      <circle
        cx="120"
        cy="120"
        r="84"
        stroke="var(--hero-foreground)"
        strokeOpacity="0.09"
        strokeWidth="44"
      />
      <circle cx="120" cy="120" r="34" fill="#9d8cff" fillOpacity="0.32" />
    </svg>
  );
}

/**
 * A screen's one large figure on the Midnight hero card: its label, the
 * figure with the ฿ and satang stepped down, and the Caption beneath it.
 */
export function DisplayFigure({
  amount,
  outflow,
  heading,
  headingId,
  caption,
  children,
  morphName,
  compact = false,
}: Readonly<DisplayFigureProps>) {
  return (
    <section
      {...(morphName && morphProps(morphName))}
      aria-labelledby={headingId}
      className={cn(
        "bg-hero text-hero-foreground shadow-hero @container relative isolate flex h-full flex-col overflow-hidden",
        compact
          ? "rounded-2xl p-5"
          : "min-h-44 rounded-3xl px-5 pt-6 pb-6 sm:min-h-48 sm:px-7 sm:pt-7 sm:pb-7",
      )}
    >
      <HeroCoin
        className={
          compact
            ? "-top-14 -right-14 size-52"
            : "-top-16 -right-16 size-60 sm:-top-20 sm:size-72"
        }
      />
      <h2 id={headingId} className="text-hero-muted text-sm font-medium">
        {heading}
      </h2>
      {/* The larger size needs the card's room as well as the viewport's, so a narrow desktop cell keeps the figure whole. */}
      <p
        className={cn(
          "mt-auto leading-none font-bold tracking-[-0.025em] wrap-anywhere",
          compact
            ? "pt-3 text-2xl @[15rem]:text-3xl"
            : "pt-4 text-4xl sm:@sm:text-5xl",
        )}
      >
        <Money
          amount={amount}
          outflow={outflow}
          display
          className="font-bold"
        />
      </p>
      <p
        className={cn(
          "text-hero-muted",
          compact ? "mt-2 text-xs" : "mt-3 text-sm",
        )}
      >
        {caption}
      </p>
      {children}
    </section>
  );
}
