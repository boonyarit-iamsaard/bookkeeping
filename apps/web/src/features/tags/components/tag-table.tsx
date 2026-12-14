import { Dialog } from "@base-ui/react/dialog";
import { formatCalendarDate } from "@bookkeeping/domain/dates";
import { Link } from "@tanstack/react-router";
import { sortFn_basic, sortFn_text } from "@tanstack/react-table";
import { Search } from "lucide-react";
import { useRef, useState } from "react";
import type { EditTagOutcome } from "@/features/tags/hooks/use-edit-tag-form";
import { EditTagFormDesktop } from "@/features/tags/screens/edit-tag-form.desktop";
import type { TagSummary } from "@/features/tags/tag-search";
import {
  searchTags,
  tagCountLabel,
  tagUsageLabel,
} from "@/features/tags/tag-search";
import { ClientDataTable } from "@/shared/components/client-data-table";
import type { DataTableColumn } from "@/shared/components/data-table";
import { dataTableColumns } from "@/shared/components/data-table";
import { RowActionsMenu } from "@/shared/components/row-actions-menu";
import { Button } from "@/shared/components/ui/button";
import { DrawerHeader, DrawerPortal } from "@/shared/components/ui/drawer";
import { DropdownMenuItem } from "@/shared/components/ui/dropdown-menu";
import { Input } from "@/shared/components/ui/input";
import { tableRowLinkClass } from "@/shared/components/ui/table";
import { ARRIVAL_CLASS } from "@/shared/helpers/arrival";
import { cn } from "@/shared/helpers/cn";
import { useEditingRow } from "@/shared/hooks/use-editing-row";

interface TagTableProps {
  tags: readonly TagSummary[];
  onDone: (tag: Readonly<TagSummary>, outcome: EditTagOutcome) => void;
}

const column = dataTableColumns<TagSummary>();

function tagColumns(
  edit: (tag: TagSummary) => void,
): readonly DataTableColumn<TagSummary>[] {
  return [
    column.accessor("name", {
      header: "Name",
      enableSorting: true,
      sortFn: sortFn_text,
      sortDescFirst: false,
      meta: { grow: true },
      cell: ({ row }) => (
        <button
          type="button"
          data-tag-row={row.original.id}
          title={row.original.name}
          onClick={() => edit(row.original)}
          className={cn(
            tableRowLinkClass,
            "block max-w-full truncate text-left font-semibold",
          )}
        >
          {row.original.name}
        </button>
      ),
    }),
    // ISO dates sort as text; a tag no current transaction carries stays last both ways.
    column.accessor((tag) => tag.lastUsedOn ?? undefined, {
      id: "lastUsed",
      header: "Last used",
      enableSorting: true,
      sortFn: sortFn_text,
      sortDescFirst: true,
      sortUndefined: "last",
      meta: { width: 140 },
      cell: ({ getValue }) => {
        const date = getValue();
        return (
          <span className="text-muted-foreground tabular-nums">
            {date ? formatCalendarDate(date) : "—"}
          </span>
        );
      },
    }),
    column.accessor("transactionCount", {
      id: "transactions",
      header: "Transactions",
      enableSorting: true,
      sortFn: sortFn_basic,
      sortDescFirst: true,
      meta: { align: "end", width: 130 },
      cell: ({ row }) => {
        const { id, name, transactionCount } = row.original;
        return transactionCount === 0 ? (
          <span className="text-muted-foreground tabular-nums">0</span>
        ) : (
          <Link
            to="/transactions"
            search={{ tagId: [id] }}
            aria-label={`${tagUsageLabel(transactionCount)} tagged ${name}`}
            className="focus-visible:ring-ring/45 relative z-1 -mx-2 -my-1 rounded-md px-2 py-1 font-semibold tabular-nums underline-offset-3 outline-none hover:underline focus-visible:ring-[3px]"
          >
            {transactionCount}
          </Link>
        );
      },
    }),
  ];
}

/** The row control that opened the drawer: the tag's name or its menu button. */
type Opener = "name" | "menu";

const OPENER_SELECTOR: Readonly<Record<Opener, string>> = {
  name: "[data-tag-row]",
  menu: "[aria-haspopup]",
};

/** The opener in a tag's row, if the row is still on screen. */
function returnTarget(tagId: string, opener: Opener): HTMLElement | null {
  return (
    document
      .querySelector(`[data-tag-row="${CSS.escape(tagId)}"]`)
      ?.closest("tr")
      ?.querySelector<HTMLElement>(OPENER_SELECTOR[opener]) ?? null
  );
}

interface NoMatchingTagsProps {
  onClear: () => void;
}

function NoMatchingTags({ onClear }: Readonly<NoMatchingTagsProps>) {
  return (
    <section
      aria-labelledby="no-matching-tags-heading"
      className="flex flex-col items-start gap-4"
    >
      <div className="flex flex-col gap-1.5">
        <h2
          id="no-matching-tags-heading"
          className="text-lg font-bold tracking-tight"
        >
          No matching tags
        </h2>
        <p className="text-muted-foreground max-w-prose text-sm leading-normal">
          No tag name contains that text. Clear the search to see all your tags.
        </p>
      </div>
      <Button variant="secondary" size="lg" onClick={onClear}>
        Clear search
      </Button>
    </section>
  );
}

/**
 * Tags newest Last used first, searchable by name, each count a link to its
 * transactions; a row's name or menu opens Edit tag in the right-hand drawer
 * (ADR 0021), and the tag it saved to is highlighted.
 */
export function TagTable({ tags, onDone }: Readonly<TagTableProps>) {
  const editing = useEditingRow<TagSummary>();
  const [dirty, setDirty] = useState(false);
  const [savedId, setSavedId] = useState<string>();
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const openedFrom = useRef<Opener>("name");
  const tag = editing.row;
  return (
    <>
      <ClientDataTable
        label="Tags"
        columns={tagColumns((row) => {
          openedFrom.current = "name";
          editing.edit(row);
        })}
        initialSorting={[{ id: "lastUsed", desc: true }]}
        rows={searchTags(tags, query).matches}
        rowId={(row) => row.id}
        rowProps={(row) => ({
          "data-saved": row.id === savedId || undefined,
          className: cn(row.id === savedId && [ARRIVAL_CLASS, "bg-primary/7"]),
        })}
        stickyHeader
        toolbarStart={
          <div className="relative w-70 max-w-full">
            <Search
              aria-hidden="true"
              strokeWidth={1.75}
              className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
            />
            <Input
              ref={searchRef}
              type="search"
              aria-label="Search tags"
              placeholder="Search tags"
              autoComplete="off"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="h-9 ps-9 sm:h-9"
            />
          </div>
        }
        toolbarEnd={
          <span className="text-muted-foreground text-sm leading-9 tabular-nums">
            {tagCountLabel(tags.length)}
          </span>
        }
        empty={
          <NoMatchingTags
            onClear={() => {
              setQuery("");
              searchRef.current?.focus();
            }}
          />
        }
        renderRowActions={(row) => (
          <RowActionsMenu record={row.name}>
            <DropdownMenuItem
              onClick={() => {
                openedFrom.current = "menu";
                editing.edit(row);
              }}
            >
              Edit
            </DropdownMenuItem>
          </RowActionsMenu>
        )}
      />
      {/* A changed name ignores the dimmed page; ✕, Cancel and Escape still close. */}
      <Dialog.Root {...editing.rootProps} disablePointerDismissal={dirty}>
        {tag && (
          <DrawerPortal
            finalFocus={() => returnTarget(tag.id, openedFrom.current)}
          >
            <DrawerHeader
              subtitle={`${tag.name} · ${tagUsageLabel(tag.transactionCount)}`}
            >
              Edit tag
            </DrawerHeader>
            <EditTagFormDesktop
              tag={tag}
              others={tags.filter((other) => other.id !== tag.id)}
              onDirtyChange={setDirty}
              onDone={(outcome) => {
                editing.close();
                setSavedId(
                  outcome.operation === "rename" ? outcome.tag.id : undefined,
                );
                onDone(tag, outcome);
              }}
              onCancel={editing.close}
            />
          </DrawerPortal>
        )}
      </Dialog.Root>
    </>
  );
}
