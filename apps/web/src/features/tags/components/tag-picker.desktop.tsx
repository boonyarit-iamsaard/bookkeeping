"use client";

import {
  MAX_TAG_NAME_LENGTH,
  MAX_TAGS_PER_TRANSACTION,
  normalizeTagName,
} from "@bookkeeping/domain/tags";
import { Hash, Plus } from "lucide-react";
import { useState } from "react";
import { TagFieldValue } from "@/features/tags/components/tag-chip";
import { useCreateTag } from "@/features/tags/hooks/use-create-tag";
import { useTagCatalog } from "@/features/tags/hooks/use-tag-catalog";
import {
  searchTags,
  tagLimitNote,
  toggleTag,
} from "@/features/tags/tag-search";
import type { PickerRow } from "@/shared/components/picker-popup";
import {
  PickerPopup,
  pickerRowTileClass,
} from "@/shared/components/picker-popup";
import { cn } from "@/shared/helpers/cn";

export interface TagPickerDesktopProps {
  id: string;
  value: readonly string[];
  onChange: (tagIds: string[]) => void;
  "aria-labelledby": string;
  "aria-describedby"?: string;
  invalid?: boolean;
  disabled?: boolean;
}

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
}: Readonly<TagPickerDesktopProps>) {
  const tags = useTagCatalog();
  const [query, setQuery] = useState("");
  const { create, serverError, clearErrors, pending } = useCreateTag({
    onCreated(created) {
      onChange(toggleTag(value, created.id));
      setQuery("");
    },
  });
  const chosen = value.flatMap((tagId) => {
    const tag = tags.find((candidate) => candidate.id === tagId);
    return tag ? [tag] : [];
  });
  const full = value.length >= MAX_TAGS_PER_TRANSACTION;
  const typed = normalizeTagName(query);
  const { matches, exactMatch } = searchTags(tags, query);
  const tooLong = typed.length > MAX_TAG_NAME_LENGTH;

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
  if (typed.length > 0 && !exactMatch) {
    let caption = "New tag";
    if (tooLong) {
      caption = `At most ${MAX_TAG_NAME_LENGTH} characters`;
    } else if (pending) {
      caption = "Creating…";
    }
    rows.push({
      id: "create",
      disabled: full || tooLong || pending,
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
