import { Hash } from "lucide-react";
import { useId, useRef, useState } from "react";
import type { components } from "@/core/api/openapi.gen";
import { chosenFirst, searchTags } from "@/features/tags/tag-search";
import type { PickerRow } from "@/shared/components/picker-list";
import { PickerList } from "@/shared/components/picker-list";
import { Button } from "@/shared/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/shared/components/ui/popover";

type ApiTag = components["schemas"]["TagSummary"];

interface HistoryTagsPopoverProps {
  tags: readonly ApiTag[];
  /** The address's tag ids, ones the app does not know included. */
  chosen: readonly string[];
  onToggle: (tagId: string) => void;
}

interface TagsListProps extends HistoryTagsPopoverProps {
  inputRef: React.Ref<HTMLInputElement>;
}

/**
 * Mounts on each open and keeps the tags as ranked then, chosen ones first, so
 * neither a tick nor a refetch moves a row.
 */
function TagsList({
  tags,
  chosen,
  onToggle,
  inputRef,
}: Readonly<TagsListProps>) {
  const [query, setQuery] = useState("");
  const [openedWith] = useState(() => chosenFirst(tags, chosen));
  const labelId = useId();
  const rows: PickerRow[] = searchTags(openedWith, query).matches.map(
    (tag) => ({
      id: tag.id,
      selected: chosen.includes(tag.id),
      onPick: () => {
        onToggle(tag.id);
        setQuery("");
      },
      content: (
        <span title={tag.name} className="min-w-0 flex-1 truncate">
          {tag.name}
        </span>
      ),
    }),
  );
  return (
    <>
      <span id={labelId} className="sr-only">
        Tags
      </span>
      <PickerList
        aria-labelledby={labelId}
        inputRef={inputRef}
        searchLabel="Search tags"
        searchPlaceholder="Search tags…"
        query={query}
        onQueryChange={setQuery}
        rows={rows}
        multiple
        empty={
          tags.length === 0
            ? "No tags yet. Add them on income and expense entries."
            : "No tag matches."
        }
        footer="Shows transactions with any chosen tag."
      />
    </>
  );
}

/**
 * Tags in the table's toolbar: a button counting what is chosen, opening a
 * searchable list that stays open while several tags are ticked.
 */
export function HistoryTagsPopover(props: Readonly<HistoryTagsPopoverProps>) {
  const inputRef = useRef<HTMLInputElement>(null);
  const count = props.chosen.length;
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="outline" size="sm" />}>
        <Hash aria-hidden="true" strokeWidth={1.75} />
        Tags{count > 0 ? ` · ${count}` : ""}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        // Always under the button, shrinking in a short window, never beside it over the chips.
        collisionAvoidance={{ side: "none", align: "shift" }}
        initialFocus={inputRef}
        className="max-h-[min(var(--available-height),26rem)] w-80 overflow-hidden"
      >
        <TagsList {...props} inputRef={inputRef} />
      </PopoverContent>
    </Popover>
  );
}
