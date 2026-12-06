"use client";

import { Dialog } from "@base-ui/react/dialog";
import type {
  CategoryKind,
  CategorySummary,
} from "@bookkeeping/domain/categories";
import { ArrowLeft, Check, ChevronDown, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { CategoryColor } from "@/features/categories/category-color";
import { CATEGORY_KIND_LABELS } from "@/features/categories/category-labels";
import type { CategoryGroup } from "@/features/categories/category-search";
import {
  categoryPath,
  searchCategories,
} from "@/features/categories/category-search";
import {
  CategoryIcon,
  CategoryTile,
  ChildMarker,
} from "@/features/categories/components/category-icon";
import type { CategoryPickerDesktopProps } from "@/features/categories/components/category-picker.desktop";
import { CategoryPickerDesktop } from "@/features/categories/components/category-picker.desktop";
import { CreateCategoryForm } from "@/features/categories/components/create-category-form";
import { useCategoryCatalog } from "@/features/categories/hooks/use-category-catalog";
import {
  CreateTile,
  SheetOption,
  useSheetOptions,
} from "@/shared/components/sheet-options";
import { Button } from "@/shared/components/ui/button";
import { fieldControlClass, Input } from "@/shared/components/ui/input";
import { SheetHeader, SheetPortal } from "@/shared/components/ui/sheet";
import { cn } from "@/shared/helpers/cn";

interface CategoryPickerProps extends CategoryPickerDesktopProps {
  /** The 1024px list under the field instead of the sheet (ADR 0017). */
  desktop?: boolean;
}

type View =
  | { name: "search" }
  | {
      name: "create";
      initialName: string;
      initialParentId?: string;
      generation: number;
    };

function CategoryRow({
  category,
  color,
  isChild,
  selected,
  onSelect,
  onKeyDown,
}: Readonly<CategoryRowProps>) {
  return (
    <SheetOption
      data-category-option={category.id}
      aria-current={selected || undefined}
      onClick={() => onSelect(category.id)}
      onKeyDown={onKeyDown}
      className={cn(
        "aria-current:bg-secondary/60",
        isChild ? "min-h-13 py-2" : "min-h-15 py-2.5",
      )}
    >
      {isChild && <ChildMarker />}
      <CategoryTile color={color} size={isChild ? "child" : "row"}>
        <CategoryIcon iconId={category.iconId} />
      </CategoryTile>
      <span
        className={cn(
          "min-w-0 flex-1 leading-snug wrap-break-word",
          isChild ? "font-medium" : "font-semibold",
        )}
      >
        {category.name}
      </span>
      {selected && (
        <Check
          aria-hidden="true"
          strokeWidth={2}
          className="text-link size-5 shrink-0"
        />
      )}
    </SheetOption>
  );
}

/** A parent row, then its children indented beneath; both are choices. */
function CategoryGroupRows({
  group,
  color,
  value,
  onSelect,
  onOptionKeyDown,
}: Readonly<CategoryGroupRowsProps>) {
  return (
    <li>
      <CategoryRow
        category={group.parent}
        color={color}
        selected={group.parent.id === value}
        onSelect={onSelect}
        onKeyDown={onOptionKeyDown}
      />
      {group.children.length > 0 && (
        <ul aria-label={`${group.parent.name} children`}>
          {group.children.map((child) => (
            <li key={child.id}>
              <CategoryRow
                category={child}
                color={color}
                isChild
                selected={child.id === value}
                onSelect={onSelect}
                onKeyDown={onOptionKeyDown}
              />
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function SearchView({
  kind,
  colorOf,
  categories,
  value,
  query,
  onQueryChange,
  onSelect,
  onCreate,
}: Readonly<SearchViewProps>) {
  const { listRef, searchId, optionKeyDown, searchKeyDown } = useSheetOptions();
  const trimmed = query.trim();
  const { groups, exactMatch } = searchCategories({ categories, kind, query });
  const offerCreate = trimmed.length > 0 && !exactMatch;
  const nothingMatched = groups.length === 0;

  // A query that fell inside exactly one parent's children most likely
  // wants to join them; anything more ambiguous leaves the parent unset.
  const impliedParent =
    groups.length === 1 && !groups[0]?.parentMatches
      ? groups[0]?.parent.id
      : undefined;

  const createRow = offerCreate && (
    <SheetOption
      onKeyDown={optionKeyDown}
      onClick={() => onCreate(trimmed, impliedParent)}
      className="min-h-15 py-2.5"
    >
      <CreateTile />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold wrap-break-word">
          Create “{trimmed}”
        </span>
        <span className="text-muted-foreground block text-sm">
          New {CATEGORY_KIND_LABELS[kind].toLowerCase()} category
        </span>
      </span>
    </SheetOption>
  );

  return (
    <>
      <SheetHeader>{CATEGORY_KIND_LABELS[kind]} category</SheetHeader>
      <div className="shrink-0 px-5 pb-3 sm:px-6">
        <div className="relative">
          <Search
            aria-hidden="true"
            strokeWidth={1.75}
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2"
          />
          <Input
            id={searchId}
            type="search"
            autoComplete="off"
            enterKeyHint="go"
            placeholder="Search or create…"
            aria-label="Search categories"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={(event) => searchKeyDown(event)}
            className="pl-11 [&::-webkit-search-cancel-button]:hidden"
          />
        </div>
      </div>
      <div
        ref={listRef}
        className="border-border/70 min-h-0 flex-1 overflow-y-auto overscroll-contain border-t pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        {nothingMatched && createRow}
        {nothingMatched && !offerCreate && (
          <p className="text-muted-foreground px-5 py-6 text-sm sm:px-6">
            No categories yet.
          </p>
        )}
        {groups.length > 0 && (
          <ul aria-label="Categories" className="divide-border/70 divide-y">
            {groups.map((group) => (
              <CategoryGroupRows
                key={group.parent.id}
                group={group}
                color={colorOf(group.parent.id)}
                value={value}
                onSelect={onSelect}
                onOptionKeyDown={optionKeyDown}
              />
            ))}
          </ul>
        )}
        {!nothingMatched && createRow}
        {!offerCreate && (
          <SheetOption
            onKeyDown={optionKeyDown}
            onClick={() => onCreate("")}
            className="min-h-15 py-2.5"
          >
            <CreateTile />
            <span className="font-semibold">New category</span>
          </SheetOption>
        )}
      </div>
    </>
  );
}

/**
 * The Category row: a trigger that reads the current choice back, and one
 * panel with two views. Search over both levels of the active tree, or
 * create a parent or child (with a missing parent) without leaving the
 * transaction. A sheet below 640px, a centred dialog from there; either
 * way the transaction form behind it keeps every value.
 */
function CategoryPickerSheet({
  id,
  kind,
  value,
  onSelect,
  invalid,
  disabled,
  "aria-labelledby": labelledBy,
  "aria-describedby": describedBy,
}: Readonly<CategoryPickerDesktopProps>) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>({ name: "search" });
  const [query, setQuery] = useState("");
  const generation = useRef(0);
  const { categories, colorOf } = useCategoryCatalog();
  const valueId = `${id}-value`;
  const selected = categories.find((category) => category.id === value);
  let selectedLabel = value
    ? "Selected category is no longer available"
    : "Choose a category";
  if (selected) {
    selectedLabel = categoryPath(selected, categories);
  }

  useEffect(
    () => () => {
      generation.current += 1;
    },
    [],
  );

  function backToSearch() {
    generation.current += 1;
    setView({ name: "search" });
  }

  function openPanel(next: boolean) {
    generation.current += 1;
    if (next) {
      setView({ name: "search" });
      setQuery("");
    }
    setOpen(next);
  }

  function choose(categoryId: string) {
    generation.current += 1;
    onSelect(categoryId);
    setOpen(false);
  }

  return (
    <Dialog.Root open={open} onOpenChange={openPanel}>
      <Dialog.Trigger
        id={id}
        disabled={disabled}
        aria-labelledby={`${labelledBy} ${valueId}`}
        aria-describedby={describedBy}
        aria-invalid={invalid}
        className={cn(
          fieldControlClass,
          "flex h-auto min-h-11 items-center gap-3 py-1 pr-3.5 pl-1.5 text-left disabled:cursor-not-allowed sm:h-auto sm:min-h-10",
        )}
      >
        <CategoryTile
          color={selected ? colorOf(selected.id) : "neutral"}
          className="size-8 rounded-md sm:size-7 [&_svg]:size-4"
        >
          <CategoryIcon iconId={selected?.iconId ?? "generic"} />
        </CategoryTile>
        <span id={valueId} className="min-w-0 flex-1 wrap-break-word">
          {selectedLabel}
        </span>
        <ChevronDown
          aria-hidden="true"
          strokeWidth={1.75}
          className="text-muted-foreground size-4 shrink-0"
        />
      </Dialog.Trigger>

      <SheetPortal>
        {view.name === "search" ? (
          <SearchView
            kind={kind}
            colorOf={colorOf}
            categories={categories}
            value={value}
            query={query}
            onQueryChange={setQuery}
            onSelect={choose}
            onCreate={(initialName, initialParentId) => {
              generation.current += 1;
              setView({
                name: "create",
                initialName,
                initialParentId,
                generation: generation.current,
              });
            }}
          />
        ) : (
          <>
            <SheetHeader
              leadingAction={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-touch"
                  aria-label="Back to search"
                  onClick={backToSearch}
                >
                  <ArrowLeft strokeWidth={1.75} className="size-5" />
                </Button>
              }
            >
              New {CATEGORY_KIND_LABELS[kind].toLowerCase()} category
            </SheetHeader>
            <CreateCategoryForm
              kind={kind}
              categories={categories}
              initialName={view.initialName}
              initialParentId={view.initialParentId}
              onCreated={(outcome) => {
                if (generation.current === view.generation) {
                  choose(outcome.category.id);
                }
              }}
              onCancel={backToSearch}
            />
          </>
        )}
      </SheetPortal>
    </Dialog.Root>
  );
}

/** The Category row: the sheet on phone, or the list under the field on desktop. */
export function CategoryPicker({
  desktop = false,
  ...props
}: Readonly<CategoryPickerProps>) {
  return desktop ? (
    <CategoryPickerDesktop {...props} />
  ) : (
    <CategoryPickerSheet {...props} />
  );
}

interface SearchViewProps {
  kind: CategoryKind;
  colorOf: (categoryId: string) => CategoryColor;
  categories: readonly CategorySummary[];
  value: string;
  query: string;
  onQueryChange: (query: string) => void;
  onSelect: (categoryId: string) => void;
  onCreate: (initialName: string, initialParentId?: string) => void;
}

interface CategoryGroupRowsProps {
  group: CategoryGroup;
  color: CategoryColor;
  value: string;
  onSelect: (categoryId: string) => void;
  onOptionKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>) => void;
}

interface CategoryRowProps {
  category: CategorySummary;
  color: CategoryColor;
  isChild?: boolean;
  selected: boolean;
  onSelect: (categoryId: string) => void;
  onKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>) => void;
}
