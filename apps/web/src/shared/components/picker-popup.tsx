"use client";

import { ChevronDown } from "lucide-react";
import { useRef, useState } from "react";
import type { PickerRow } from "@/shared/components/picker-list";
import { PickerList } from "@/shared/components/picker-list";
import { fieldControlClass } from "@/shared/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/shared/components/ui/popover";
import { cn } from "@/shared/helpers/cn";

// The form's desktop picker: a field-shaped button that opens, under it, the
// Wallet Select's popup shell (the field's width, 26rem at most, the Float
// surface growing in from the field) holding a PickerList. Category and Tags
// read this way from 1024px; phone keeps its sheets.

interface PickerPopupProps {
  id: string;
  "aria-labelledby": string;
  "aria-describedby"?: string;
  invalid?: boolean;
  disabled?: boolean;
  /** The 28px tile that leads the field. */
  leading: React.ReactNode;
  /** The field's read-back of what is chosen. */
  value: React.ReactNode;
  searchLabel: string;
  query: string;
  onQueryChange: (query: string) => void;
  rows: readonly PickerRow[];
  /** Several picks keep the list open (and the query, for the row to clear); a single pick closes it. */
  multiple?: boolean;
  empty: React.ReactNode;
  footer?: React.ReactNode;
}

/** Enter on a closed picker field saves the form, as Enter in a text field does. */
export function submitFormOnEnter(
  event: React.KeyboardEvent<HTMLElement>,
): void {
  if (event.key === "Enter") {
    event.preventDefault();
    event.currentTarget.closest("form")?.requestSubmit();
  }
}

/**
 * Escape closes the list with focus back on the field. Enter on the closed
 * field still saves the form.
 */
export function PickerPopup({
  id,
  invalid,
  disabled,
  leading,
  value,
  searchLabel,
  query,
  onQueryChange,
  rows,
  multiple = false,
  empty,
  footer,
  "aria-labelledby": labelledBy,
  "aria-describedby": describedBy,
}: Readonly<PickerPopupProps>) {
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const valueId = `${id}-value`;

  function changeOpen(next: boolean) {
    onQueryChange("");
    setOpen(next);
  }

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger
        id={id}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-labelledby={`${labelledBy} ${valueId}`}
        aria-describedby={describedBy}
        aria-invalid={invalid}
        onKeyDown={(event) => {
          if (!open) {
            submitFormOnEnter(event);
          }
        }}
        className={cn(
          fieldControlClass,
          "group/picker flex h-auto min-h-10 items-start gap-3 py-[5px] pr-3.5 pl-1.5 text-left disabled:cursor-not-allowed sm:h-auto sm:min-h-10",
          open && "border-ring",
        )}
      >
        {leading}
        <span
          id={valueId}
          className="flex min-h-7 min-w-0 flex-1 flex-wrap items-center gap-x-1.5"
        >
          {value}
        </span>
        <span className="flex h-7 shrink-0 items-center">
          <ChevronDown
            aria-hidden="true"
            strokeWidth={1.75}
            className="text-muted-foreground ease-out-expo size-4 transition-transform duration-200 group-data-popup-open/picker:rotate-180 motion-reduce:transition-none"
          />
        </span>
      </PopoverTrigger>
      <PopoverContent
        initialFocus={inputRef}
        className="max-h-[min(var(--available-height),26rem)] w-(--anchor-width) min-w-48 overflow-hidden"
      >
        <PickerList
          aria-labelledby={labelledBy}
          inputRef={inputRef}
          searchLabel={searchLabel}
          searchPlaceholder="Search or create…"
          query={query}
          onQueryChange={onQueryChange}
          rows={rows}
          multiple={multiple}
          onPicked={multiple ? undefined : () => changeOpen(false)}
          empty={empty}
          footer={footer}
        />
      </PopoverContent>
    </Popover>
  );
}
