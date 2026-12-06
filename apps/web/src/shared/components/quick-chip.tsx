import { Check } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { cn } from "@/shared/helpers/cn";

interface QuickChipProps {
  selected: boolean;
  onClick: () => void;
  /** 28px at 13px for the desktop form; phone keeps the 44px tap target. */
  desktop?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
}

/**
 * A one-tap choice beside a field, like Today or Yesterday: a Mist pill,
 * Iris Tonal with a check once chosen.
 */
export function QuickChip({
  selected,
  onClick,
  desktop = false,
  disabled,
  children,
}: Readonly<QuickChipProps>) {
  return (
    <Button
      type="button"
      variant={selected ? "secondary" : "ghost"}
      size="lg"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "rounded-full",
        desktop
          ? "h-7 gap-1 px-3 text-[0.8125rem] sm:h-7 [&_svg]:size-3.5"
          : "h-11 px-4 sm:h-10",
        selected ? "hover:bg-secondary" : "bg-muted hover:bg-muted/70",
      )}
    >
      {selected && <Check aria-hidden="true" strokeWidth={2.25} />}
      {children}
    </Button>
  );
}
