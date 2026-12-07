import type * as React from "react";
import { Input } from "@/shared/components/ui/input";
import { cn } from "@/shared/helpers/cn";

interface AmountInputProps
  extends Omit<React.ComponentProps<typeof Input>, "type" | "inputMode"> {
  /** Compact 48px / 22px scale for desktop forms; phone keeps 64px / 30px. */
  compact?: boolean;
}

/**
 * The form's figure: a large baht amount between a ฿ prefix and a THB
 * suffix, both decoration only. Callers bring the field's id, value, and
 * error wiring; the screen's label and description stay with its Field.
 */
export function AmountInput({
  compact = false,
  className,
  ...props
}: Readonly<AmountInputProps>) {
  return (
    <div className="relative">
      <span
        aria-hidden="true"
        className={cn(
          "money text-muted-foreground pointer-events-none absolute inset-y-0 flex items-center",
          compact ? "left-4 text-lg" : "left-5 text-xl",
        )}
      >
        ฿
      </span>
      <Input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        placeholder="0.00"
        className={cn(
          "money text-foreground",
          compact
            ? "h-12 pr-14 pl-10 text-[1.375rem] sm:h-12 md:text-[1.375rem]"
            : "h-16 pr-16 pl-11 text-3xl sm:h-16 md:text-3xl",
          className,
        )}
        {...props}
      />
      <span
        aria-hidden="true"
        className={cn(
          "text-muted-foreground pointer-events-none absolute inset-y-0 flex items-center text-sm font-medium",
          compact ? "right-4" : "right-5",
        )}
      >
        THB
      </span>
    </div>
  );
}
