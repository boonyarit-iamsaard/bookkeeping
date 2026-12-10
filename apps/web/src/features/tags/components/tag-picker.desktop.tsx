"use client";

import { Hash, Plus } from "lucide-react";
import { useState } from "react";
import { TagFieldValue } from "@/features/tags/components/tag-chip";
import { useCreateTag } from "@/features/tags/hooks/use-create-tag";
import { useTagCatalog } from "@/features/tags/hooks/use-tag-catalog";
import type { TagFieldProps } from "@/features/tags/tag-field.types";
import {
  chosenTags,
  tagCreation,
  tagLimitNote,
  toggleTag,
} from "@/features/tags/tag-search";
import type { PickerRow } from "@/shared/components/picker-list";
import { pickerRowTileClass } from "@/shared/components/picker-list";
import { PickerPopup } from "@/shared/components/picker-popup";
import { cn } from "@/shared/helpers/cn";

/**
 * The Tags field from 1024px: a list under the field that stays open while
 * tags toggle, recent tags first, so no chip row sits beneath. A typed name
 * that matches no tag is created from the list.
 */
export function TagPickerDesktop({
  id,
  value,
  onChange,
  invalid,
  disabled,
  "aria-labelledby": labelledBy,
  "aria-describedby": describedBy,
}: Readonly<TagFieldProps>) {
  const tags = useTagCatalog();
  const [query, setQuery] = useState("");
  const { create, serverError, clearErrors, pending } = useCreateTag({
    onCreated(created) {
      onChange(toggleTag(value, created.id));
      setQuery("");
    },
  });
  const chosen = chosenTags(tags, value);
  const { typed, matches, full, offerCreate, canCreate, caption } = tagCreation(
    { tags, value, query, pending },
  );

  function changeQuery(next: string) {
    clearErrors();
    setQuery(next);
  }

  const rows: PickerRow[] = matches.map((tag) => {
    const selected = value.includes(tag.id);
    return {
      id: tag.id,
      selected,
      disabled: full && !selected,
      onPick: () => {
        onChange(toggleTag(value, tag.id));
        changeQuery("");
      },
      content: (
        <>
          <span
            className={cn(pickerRowTileClass, "bg-muted text-muted-foreground")}
          >
            <Hash aria-hidden="true" strokeWidth={2} />
          </span>
          <span title={tag.name} className="min-w-0 flex-1 truncate">
            {tag.name}
          </span>
          <span className="text-muted-foreground shrink-0 text-[0.8125rem] tabular-nums">
            {tag.transactionCount}
          </span>
        </>
      ),
    };
  });
  if (offerCreate) {
    rows.push({
      id: "create",
      disabled: !canCreate,
      onPick: () => void create(typed),
      content: (
        <>
          <span
            className={cn(
              pickerRowTileClass,
              "bg-secondary text-secondary-foreground",
            )}
          >
            <Plus aria-hidden="true" strokeWidth={2} />
          </span>
          <span className="min-w-0 flex-1 truncate font-medium">
            Create “{typed}”
          </span>
          <span className="text-muted-foreground shrink-0 text-[0.8125rem]">
            {caption}
          </span>
        </>
      ),
    });
  }

  return (
    <PickerPopup
      id={id}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      invalid={invalid}
      disabled={disabled}
      multiple
      leading={
        <span className="bg-muted text-muted-foreground flex size-7 shrink-0 items-center justify-center rounded-md">
          <Hash aria-hidden="true" strokeWidth={2} className="size-4" />
        </span>
      }
      value={<TagFieldValue chosen={chosen} rowClassName="min-h-7" />}
      searchLabel="Search tags"
      query={query}
      onQueryChange={changeQuery}
      rows={rows}
      empty="No tags yet. Type a name to create the first one."
      footer={
        <span className={cn(serverError && "text-destructive")}>
          {serverError ?? tagLimitNote(value.length)}
        </span>
      }
    />
  );
}
