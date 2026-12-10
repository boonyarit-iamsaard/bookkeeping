"use client";

import { Check, Search } from "lucide-react";
import { useId, useState } from "react";
import { cn } from "@/shared/helpers/cn";
import {
  firstActiveIndex,
  stepActiveIndex,
} from "@/shared/helpers/picker-navigation";

// A searchable list with a keyboard highlight: a search box above one-line
// 36px rows, an empty message and a footer. It fills whatever popup shell
// holds it, so the form's field-shaped picker and any other opener share it.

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

interface PickerListProps {
  "aria-labelledby": string;
  /** The search box, which the shell focuses when it opens. */
  inputRef: React.Ref<HTMLInputElement>;
  searchLabel: string;
  searchPlaceholder: string;
  query: string;
  onQueryChange: (query: string) => void;
  rows: readonly PickerRow[];
  /** Marks the listbox multiselectable; whether a pick closes the list is the shell's call, through `onPicked`. */
  multiple?: boolean;
  /** Runs after a row is picked, for a shell to close on a single pick. */
  onPicked?: () => void;
  empty: React.ReactNode;
  footer?: React.ReactNode;
}

interface Cursor {
  query: string;
  index: number;
}

/** ↑/↓ move the highlight and Enter picks it. */
export function PickerList({
  inputRef,
  searchLabel,
  searchPlaceholder,
  query,
  onQueryChange,
  rows,
  multiple = false,
  onPicked,
  empty,
  footer,
  "aria-labelledby": labelledBy,
}: Readonly<PickerListProps>) {
  // The highlight belongs to the query it was moved under; a new query
  // starts again on the first pickable row. The shell mounts the list on
  // each open, so a reopened list starts fresh.
  const [cursor, setCursor] = useState<Cursor | null>(null);
  const listId = useId();
  const optionId = (index: number) => `${listId}-option-${index}`;
  const kept = cursor?.query === query ? cursor.index : -1;
  const active =
    kept >= 0 && kept < rows.length ? kept : firstActiveIndex(rows);

  function pick(row: PickerRow | undefined) {
    if (!row || row.heading || row.disabled) {
      return;
    }
    row.onPick?.();
    onPicked?.();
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
    <>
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
          placeholder={searchPlaceholder}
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
                !row.disabled && index !== active && setCursor({ query, index })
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
    </>
  );
}

/** A list row's 24px tile, for a create row's ＋ and other glyphs. */
export const pickerRowTileClass =
  "flex size-6 shrink-0 items-center justify-center rounded-md [&_svg]:size-3.5";
