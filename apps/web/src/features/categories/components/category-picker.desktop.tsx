"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Plus } from "lucide-react";
import { useRef, useState } from "react";
import type { CategoryFieldProps } from "@/features/categories/category-field.types";
import { CATEGORY_KIND_LABELS } from "@/features/categories/category-labels";
import {
  categoryListRows,
  chosenCategoryLabel,
  impliedParentId,
  searchCategories,
} from "@/features/categories/category-search";
import {
  CategoryIcon,
  CategoryTile,
} from "@/features/categories/components/category-icon";
import { CreateCategoryForm } from "@/features/categories/components/create-category-form";
import { useCategoryCatalog } from "@/features/categories/hooks/use-category-catalog";
import type { PickerRow } from "@/shared/components/picker-list";
import { pickerRowTileClass } from "@/shared/components/picker-list";
import { PickerPopup } from "@/shared/components/picker-popup";
import { SheetHeader, SheetPortal } from "@/shared/components/ui/sheet";
import { cn } from "@/shared/helpers/cn";

interface Creating {
  name: string;
  parentId?: string;
  generation: number;
}

/**
 * The Category field from 1024px: a list under the field with parents and
 * their children always shown, searched in place. Creating a category needs
 * a name, a parent and an icon, so it opens the existing create dialog.
 */
export function CategoryPickerDesktop({
  id,
  kind,
  value,
  onSelect,
  invalid,
  disabled,
  "aria-labelledby": labelledBy,
  "aria-describedby": describedBy,
}: Readonly<CategoryFieldProps>) {
  const { categories, colorOf } = useCategoryCatalog();
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState<Creating | null>(null);
  // A create that resolves after its dialog closed must not pick anything.
  const generation = useRef(0);
  const selected = categories.find((category) => category.id === value);
  const selectedLabel = chosenCategoryLabel(value, categories);

  const trimmed = query.trim();
  const { groups, exactMatch } = searchCategories({ categories, kind, query });
  const impliedParent = impliedParentId(groups);

  function openCreate(name: string, parentId?: string) {
    generation.current += 1;
    setCreating({ name, parentId, generation: generation.current });
  }

  function closeCreate() {
    generation.current += 1;
    setCreating(null);
  }

  const rows: PickerRow[] = categoryListRows({ categories, kind, query }).map(
    ({ category, child, heading }) => ({
      id: category.id,
      heading,
      inset: child,
      selected: category.id === value,
      onPick: () => onSelect(category.id),
      content: (
        <>
          <CategoryTile
            color={colorOf(category.id)}
            className="size-6 rounded-md [&_svg]:size-3.5"
          >
            <CategoryIcon iconId={category.iconId} />
          </CategoryTile>
          <span
            title={category.name}
            className={cn(
              "min-w-0 flex-1 truncate",
              !child && !heading && "font-medium",
            )}
          >
            {category.name}
          </span>
        </>
      ),
    }),
  );
  const offerCreate = trimmed.length > 0 && !exactMatch;
  rows.push({
    id: "create",
    onPick: () =>
      offerCreate ? openCreate(trimmed, impliedParent) : openCreate(""),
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
          {offerCreate ? `Create “${trimmed}”` : "New category…"}
        </span>
        {offerCreate && (
          <span className="text-muted-foreground shrink-0 text-[0.8125rem]">
            New category…
          </span>
        )}
      </>
    ),
  });

  return (
    <>
      <PickerPopup
        id={id}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        invalid={invalid}
        disabled={disabled}
        leading={
          <CategoryTile
            color={selected ? colorOf(selected.id) : "neutral"}
            className="size-7 rounded-md [&_svg]:size-4"
          >
            <CategoryIcon iconId={selected?.iconId ?? "generic"} />
          </CategoryTile>
        }
        value={<span className="min-w-0 wrap-break-word">{selectedLabel}</span>}
        searchLabel="Search categories"
        query={query}
        onQueryChange={setQuery}
        rows={rows}
        empty="No categories yet."
      />
      <Dialog.Root
        open={creating !== null}
        onOpenChange={(next) => !next && closeCreate()}
      >
        <SheetPortal finalFocus={() => document.getElementById(id)}>
          <SheetHeader>
            New {CATEGORY_KIND_LABELS[kind].toLowerCase()} category
          </SheetHeader>
          {creating && (
            <CreateCategoryForm
              kind={kind}
              categories={categories}
              initialName={creating.name}
              initialParentId={creating.parentId}
              onCreated={(outcome) => {
                if (generation.current === creating.generation) {
                  onSelect(outcome.category.id);
                  closeCreate();
                }
              }}
              onCancel={closeCreate}
            />
          )}
        </SheetPortal>
      </Dialog.Root>
    </>
  );
}
