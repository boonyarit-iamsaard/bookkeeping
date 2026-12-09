import type { CategorySummary } from "@bookkeeping/domain/categories";
import { Link } from "@tanstack/react-router";
import type { SortingState } from "@tanstack/react-table";
import { functionalUpdate, useTable } from "@tanstack/react-table";
import type * as React from "react";
import { useEffect, useMemo, useState } from "react";
import type { CategoryColor } from "@/features/categories/category-color";
import type {
  CategoriesView,
  CategoryEntriesRow,
  CategoryFamily,
  CategorySort,
} from "@/features/categories/category-filters";
import { buildCategorySections } from "@/features/categories/category-filters";
import {
  CATEGORY_KIND_LABELS,
  categoryCountLabel,
  categoryRowCountLabel,
  categorySubtitle,
} from "@/features/categories/category-labels";
import {
  useDrawerSavedCategoryHighlight,
  useOpenEditCategoryDrawer,
  useOpenNewCategoryDrawer,
} from "@/features/categories/components/category-drawer";
import {
  CategoryIcon,
  CategoryTile,
} from "@/features/categories/components/category-icon";
import type { DataTableColumn } from "@/shared/components/data-table";
import {
  DataTableGrid,
  dataTableColumns,
  dataTableFeatures,
} from "@/shared/components/data-table";
import {
  columnDefaultsOf,
  DataTableEmptySlot,
  DataTableToolbar,
  menuColumnsOf,
} from "@/shared/components/data-table-chrome";
import { useStoredColumnVisibility } from "@/shared/components/data-table-columns";
import { RowActionsMenu } from "@/shared/components/row-actions-menu";
import {
  DropdownMenuItem,
  DropdownMenuLinkItem,
} from "@/shared/components/ui/dropdown-menu";
import {
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  tableRowLinkClass,
} from "@/shared/components/ui/table";
import { ARRIVAL_CLASS } from "@/shared/helpers/arrival";
import { cn } from "@/shared/helpers/cn";

interface CategoryDataTableProps {
  categories: readonly CategorySummary[];
  /** Current entry counts by category id; absent means none. */
  usage: Readonly<Record<string, number>>;
  view: Readonly<CategoriesView>;
  colorOf: (categoryId: string) => CategoryColor;
  toolbarStart?: React.ReactNode;
  toolbarEnd?: React.ReactNode;
  empty?: React.ReactNode;
}

const column = dataTableColumns<CategoryEntriesRow>();

// The table draws its own rows; these columns give the header its sorting and the Columns menu.
const COLUMNS: readonly DataTableColumn<CategoryEntriesRow>[] = [
  column.accessor((row) => row.category.name, {
    id: "name",
    header: "Category",
    enableSorting: true,
    enableHiding: false,
    sortDescFirst: false,
    meta: { minWidth: 240 },
  }),
  column.accessor("entries", {
    id: "entries",
    header: "Entries",
    enableSorting: true,
    enableHiding: true,
    sortDescFirst: true,
    meta: { align: "end", width: 112 },
  }),
];

function toCategorySort(sorting: SortingState): CategorySort | undefined {
  const [first] = sorting;
  if (first?.id === "name" || first?.id === "entries") {
    return { id: first.id, desc: first.desc };
  }
  return undefined;
}

interface CategoryRowProps {
  row: CategoryEntriesRow;
  /** The parent's name for a child; null for a parent. */
  parentName: string | null;
  color: CategoryColor;
  showEntries: boolean;
  saved: boolean;
  className?: string;
  /** Drawn in the Category cell before the tile, such as a family's guide line. */
  guide?: React.ReactNode;
}

/** One category's row: its name opens Edit, and its menu edits, adds a child, or lists its transactions. */
function CategoryRow({
  row,
  parentName,
  color,
  showEntries,
  saved,
  className,
  guide,
}: Readonly<CategoryRowProps>) {
  const openEditCategory = useOpenEditCategoryDrawer();
  const openNewCategory = useOpenNewCategoryDrawer();
  const { category } = row;
  const isChild = parentName !== null;
  function edit() {
    openEditCategory?.({
      categoryId: category.id,
      subtitle: categorySubtitle({
        kind: category.kind,
        name: category.name,
        parentName,
      }),
    });
  }
  return (
    <TableRow
      data-saved={saved || undefined}
      className={cn(
        "hover:bg-accent/70 scroll-mt-28",
        saved && [ARRIVAL_CLASS, "bg-primary/7"],
        className,
      )}
    >
      <TableCell className={cn(isChild && "py-2.5")}>
        {guide}
        {/* Unpositioned flex wrapper keeps the stretched row button's ::after covering the row. */}
        <div
          className={cn(
            "flex min-w-0 items-center",
            isChild ? "gap-2.5 ps-[4.125rem]" : "gap-2",
          )}
        >
          {/* The family's chevron goes in this slot, so names line up. */}
          {!isChild && <span aria-hidden="true" className="size-6 shrink-0" />}
          <CategoryTile
            color={color}
            className={
              isChild
                ? "size-5 rounded-[5px] [&_svg]:size-3"
                : "-my-0.5 size-6 rounded-md [&_svg]:size-3.5"
            }
          >
            <CategoryIcon iconId={category.iconId} />
          </CategoryTile>
          <button
            type="button"
            data-category-row={category.id}
            title={category.name}
            onClick={edit}
            className={cn(
              tableRowLinkClass,
              "min-w-0 truncate text-left",
              !isChild && "ms-0.5 font-semibold",
            )}
          >
            {category.name}
          </button>
          {category.isProtected && (
            <span className="bg-muted text-muted-foreground -my-0.5 shrink-0 rounded-full px-2 py-0.5 text-xs font-normal">
              Protected
            </span>
          )}
        </div>
      </TableCell>
      {showEntries && (
        <TableCell
          className={cn(
            "text-muted-foreground text-right tabular-nums",
            isChild && "py-2.5",
          )}
        >
          {row.entries}
        </TableCell>
      )}
      <TableCell
        className={cn("relative z-1 text-right", isChild ? "py-1" : "py-1.5")}
      >
        <RowActionsMenu record={category.name}>
          <DropdownMenuItem onClick={edit}>Edit</DropdownMenuItem>
          {!isChild && !category.isProtected && (
            <DropdownMenuItem
              onClick={() =>
                openNewCategory?.({
                  kind: category.kind,
                  parentId: category.id,
                })
              }
            >
              Add child category
            </DropdownMenuItem>
          )}
          <DropdownMenuLinkItem
            render={
              <Link to="/transactions" search={{ categoryId: category.id }} />
            }
          >
            View transactions
          </DropdownMenuLinkItem>
        </RowActionsMenu>
      </TableCell>
    </TableRow>
  );
}

interface CategoryFamilyRowsProps {
  family: CategoryFamily;
  color: CategoryColor;
  showEntries: boolean;
  savedId: string | undefined;
}

/** A parent and its children read as one block: a guide line joins them and no border crosses it. */
function CategoryFamilyRows({
  family,
  color,
  showEntries,
  savedId,
}: Readonly<CategoryFamilyRowsProps>) {
  const { children } = family;
  const hasChildren = children.length > 0;
  return (
    <>
      <CategoryRow
        row={family}
        parentName={null}
        color={color}
        showEntries={showEntries}
        saved={family.category.id === savedId}
        className={cn(hasChildren && "border-b-transparent")}
        guide={
          hasChildren && (
            // From below the parent's tile, centred on it: 24px slot + 8px gap + 12px.
            <span
              aria-hidden="true"
              className="bg-border absolute top-[calc(50%+0.75rem)] bottom-0 left-[2.75rem] w-px"
            />
          )
        }
      />
      {children.map((child, index) => {
        const last = index === children.length - 1;
        return (
          <CategoryRow
            key={child.category.id}
            row={child}
            parentName={family.category.name}
            color={color}
            showEntries={showEntries}
            saved={child.category.id === savedId}
            className={cn(!last && "border-b-transparent")}
            guide={
              <span
                aria-hidden="true"
                className={cn(
                  "bg-border absolute top-0 left-[2.75rem] w-px",
                  last ? "h-1/2" : "h-full",
                )}
              />
            }
          />
        );
      })}
    </>
  );
}

/**
 * The desktop Categories table: the whole tree, unpaged, in an Expense section
 * then an Income section, sortable within each level.
 */
export function CategoryDataTable({
  categories,
  usage,
  view,
  colorOf,
  toolbarStart,
  toolbarEnd,
  empty,
}: Readonly<CategoryDataTableProps>) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnVisibility, setColumnVisibility] = useStoredColumnVisibility(
    "bookkeeping.categories-columns",
    columnDefaultsOf(COLUMNS),
  );
  const table = useTable({
    features: dataTableFeatures,
    columns: [...COLUMNS],
    data: [],
    state: { sorting, columnVisibility },
    manualSorting: true,
    onSortingChange: (updater) =>
      setSorting(functionalUpdate(updater, sorting)),
    onColumnVisibilityChange: (updater) =>
      setColumnVisibility(functionalUpdate(updater, columnVisibility)),
    enableMultiSort: false,
    enableSortingRemoval: false,
    defaultColumn: { enableSorting: false, enableHiding: false },
  });

  const sections = useMemo(
    () =>
      buildCategorySections({
        categories,
        usage,
        view,
        sort: toCategorySort(sorting),
      }),
    [categories, usage, view, sorting],
  );
  const shownIds = useMemo(
    () =>
      sections.flatMap((section) =>
        section.families.flatMap((family) => [
          family.category.id,
          ...family.children.map((child) => child.category.id),
        ]),
      ),
    [sections],
  );
  const savedId = useDrawerSavedCategoryHighlight(shownIds);
  // The whole tree may run past the window, so a saved row is brought into view once it shows.
  const shownSavedId =
    savedId && shownIds.includes(savedId) ? savedId : undefined;
  useEffect(() => {
    if (shownSavedId) {
      document
        .querySelector(`[data-category-row="${shownSavedId}"]`)
        ?.closest("tr")
        ?.scrollIntoView({ block: "nearest" });
    }
  }, [shownSavedId]);

  const showEntries = table.getColumn("entries")?.getIsVisible() ?? true;
  const columnCount = table.getVisibleLeafColumns().length + 1;
  const displayedCount = sections.reduce(
    (total, section) => total + section.count,
    0,
  );

  return (
    <div className="flex flex-col">
      <DataTableToolbar
        toolbarStart={toolbarStart}
        toolbarEnd={toolbarEnd}
        columns={menuColumnsOf(table)}
      />
      {sections.length === 0 ? (
        <DataTableEmptySlot>{empty}</DataTableEmptySlot>
      ) : (
        <>
          <DataTableGrid
            label="Categories"
            table={table}
            rowProps={undefined}
            // Only its presence matters: the grid then keeps a column for each row's menu.
            renderRowActions={() => null}
            stickyHeader
            body={sections.map((section) => (
              <TableBody key={section.kind}>
                <TableRow>
                  <TableHead
                    scope="rowgroup"
                    colSpan={columnCount}
                    className="h-auto pt-5 pb-2 text-xs"
                  >
                    {CATEGORY_KIND_LABELS[section.kind]} ·{" "}
                    {categoryCountLabel(section.count)}
                  </TableHead>
                </TableRow>
                {section.families.map((family) => (
                  <CategoryFamilyRows
                    key={family.category.id}
                    family={family}
                    color={colorOf(family.category.id)}
                    showEntries={showEntries}
                    savedId={savedId}
                  />
                ))}
              </TableBody>
            ))}
          />
          <p className="text-muted-foreground border-t py-3 text-sm tabular-nums">
            {categoryRowCountLabel({
              filtered: view.hasFilters,
              displayedCount,
              totalCount: categories.length,
            })}
          </p>
        </>
      )}
    </div>
  );
}
