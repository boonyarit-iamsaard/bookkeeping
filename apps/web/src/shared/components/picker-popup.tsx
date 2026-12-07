"use client";

import { Check, ChevronDown, Search } from "lucide-react";
import { useId, useRef, useState } from "react";
import { fieldControlClass } from "@/shared/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/shared/components/ui/popover";
import { cn } from "@/shared/helpers/cn";
import {
  firstActiveIndex,
  stepActiveIndex,
} from "@/shared/helpers/picker-navigation";

// The desktop pickers' list: a field-shaped button that opens, under it, the
// Wallet Select's popup shell (the field's width, 26rem at most, the Float
// surface growing in from the field) holding a search box and one-line 36px
// rows. Category and Tags read this way from 1024px; phone keeps its sheets.

export interface PickerRow {
  id: string;
  content: React.ReactNode;
  /** Listed for context only, greyed: never highlighted or picked. */
  heading?: boolean;
  selected?: boolean;
  disabled?: boolean;
  /** A child, indented beneath its parent. */
  inset?: boolean;
  onPick?: () => void;
}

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

interface Cursor {
  query: string;
  index: number;
}

/**
 * ↑/↓ move the highlight, Enter picks it, and Escape closes the list with
 * focus back on the field. Enter on the closed field still saves the form.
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
  // The highlight belongs to the query it was moved under; a new query
  // starts again on the first pickable row.
  const [cursor, setCursor] = useState<Cursor | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const valueId = `${id}-value`;
  const optionId = (index: number) => `${listId}-option-${index}`;
  const kept = cursor?.query === query ? cursor.index : -1;
  const active =
    kept >= 0 && kept < rows.length ? kept : firstActiveIndex(rows);

  function changeOpen(next: boolean) {
    setCursor(null);
    onQueryChange("");
    setOpen(next);
  }

  function pick(row: PickerRow | undefined) {
    if (!row || row.heading || row.disabled) {
      return;
    }
    row.onPick?.();
    if (!multiple) {
      changeOpen(false);
    }
  }

  function move(step: 1 | -1) {
    const next = stepActiveIndex(rows, { from: active, step });
    setCursor({ query, index: next });
    document
      .getElementById(optionId(next))
      ?.scrollIntoView({ block: "nearest" });
  }

  function onSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) {
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      move(event.key === "ArrowDown" ? 1 : -1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      pick(rows[active]);
    }
  }

  function onOptionKeyDown(
    event: React.KeyboardEvent<HTMLDivElement>,
    row: PickerRow,
  ) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      pick(row);
    }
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
        <div className="border-border/70 flex h-10 shrink-0 items-center gap-2 border-b px-3 text-sm">
          <Search
            aria-hidden="true"
            strokeWidth={1.75}
            className="text-muted-foreground size-4 shrink-0"
          />
          <input
            ref={inputRef}
            role="combobox"
            autoComplete="off"
            aria-label={searchLabel}
            aria-expanded="true"
            aria-autocomplete="list"
            aria-controls={listId}
            aria-activedescendant={active >= 0 ? optionId(active) : undefined}
            placeholder="Search or create…"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={onSearchKeyDown}
            className="placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent outline-none"
          />
        </div>
        <div
          id={listId}
          role="listbox"
          aria-labelledby={labelledBy}
          aria-multiselectable={multiple || undefined}
          className="min-h-0 flex-1 scrollbar-thin [scrollbar-color:var(--border)_transparent] overflow-y-auto overscroll-contain p-1"
        >
          {rows.length === 0 && (
            <p className="text-muted-foreground px-2.5 py-2 text-sm">{empty}</p>
          )}
          {rows.map((row, index) =>
            row.heading ? (
              <div
                key={row.id}
                id={optionId(index)}
                className="text-muted-foreground flex min-h-9 items-center gap-2.5 px-2.5 py-1.5 text-sm"
              >
                {row.content}
              </div>
            ) : (
              <div
                key={row.id}
                id={optionId(index)}
                role="option"
                tabIndex={-1}
                aria-selected={Boolean(row.selected)}
                aria-disabled={row.disabled || undefined}
                onMouseDown={(event) => event.preventDefault()}
                onMouseMove={() =>
                  !row.disabled &&
                  index !== active &&
                  setCursor({ query, index })
                }
                onClick={() => pick(row)}
                onKeyDown={(event) => onOptionKeyDown(event, row)}
                className={cn(
                  "flex min-h-9 cursor-default items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm",
                  index === active && "bg-accent",
                  row.disabled && "opacity-50",
                  row.inset && "pl-10",
                )}
              >
                {row.content}
                {row.selected && (
                  <Check
                    aria-hidden="true"
                    strokeWidth={2}
                    className="text-link ml-auto size-4 shrink-0"
                  />
                )}
              </div>
            ),
          )}
        </div>
        {footer && (
          <div
            aria-live="polite"
            className="border-border/70 text-muted-foreground shrink-0 border-t px-3 py-2 text-[0.8125rem]"
          >
            {footer}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** A list row's 24px tile, for a create row's ＋ and other glyphs. */
export const pickerRowTileClass =
  "flex size-6 shrink-0 items-center justify-center rounded-md [&_svg]:size-3.5";
