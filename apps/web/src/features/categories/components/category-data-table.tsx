import type { CategorySummary } from "@bookkeeping/domain/categories";
import { Link } from "@tanstack/react-router";
import type { SortingState } from "@tanstack/react-table";
import { functionalUpdate, useTable } from "@tanstack/react-table";
import { ChevronRight } from "lucide-react";
import type * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CategoryColor } from "@/features/categories/category-color";
import type {
  CategoriesView,
  CategoryEntriesRow,
  CategoryFamily,
  CategorySort,
  CategorySortId,
} from "@/features/categories/category-filters";
import {
  buildCategorySections,
  CATEGORY_SORT_IDS,
} from "@/features/categories/category-filters";
import {
  CATEGORY_KIND_LABELS,
  categoryCountLabel,
  categoryRowCountLabel,
  categorySubtitle,
} from "@/features/categories/category-labels";
import { foldCategoryName } from "@/features/categories/category-search";
import {
  useDrawerSavedCategoryHighlight,
  useOpenEditCategoryDrawer,
  useOpenNewCategoryDrawer,
} from "@/features/categories/components/category-drawer";
import {
  CategoryIcon,
  CategoryTile,
} from "@/features/categories/components/category-icon";
import { useCollapsedCategoryFamilies } from "@/features/categories/hooks/use-collapsed-category-families";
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
  query?: string;
  colorOf: (categoryId: string) => CategoryColor;
  toolbarStart?: React.ReactNode;
  toolbarEnd?: React.ReactNode;
  empty?: React.ReactNode;
}

const column = dataTableColumns<CategoryEntriesRow>();

// The table draws its own rows; these columns give the header its sorting and the Columns menu.
const COLUMNS: readonly DataTableColumn<CategoryEntriesRow>[] = [
  column.accessor((row) => row.category.name, {
    id: "name" satisfies CategorySortId,
    header: "Category",
    enableSorting: true,
    enableHiding: false,
    sortDescFirst: false,
    meta: { minWidth: 240 },
  }),
  column.accessor("entries", {
    id: "entries" satisfies CategorySortId,
    header: "Entries",
    enableSorting: true,
    enableHiding: true,
    sortDescFirst: true,
    meta: { align: "end", width: 112 },
  }),
];

function toCategorySort(sorting: SortingState): CategorySort | undefined {
  const [first] = sorting;
  const id = CATEGORY_SORT_IDS.find((sortId) => sortId === first?.id);
  return id && first ? { id, desc: first.desc } : undefined;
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
  /** A parent's disclosure chevron, in the slot before its tile. */
  disclosure?: React.ReactNode;
  /** A closed parent's child count, shown after its name. */
  closedCount?: number;
  /** False while a child's family is closed: its cells collapse and leave the tab order. */
  open?: boolean;
}

interface RevealProps {
  open: boolean;
  className: string;
  children: React.ReactNode;
}

/** Collapses a cell's content to zero height; padding lives inside so it collapses too. */
function Reveal({ open, className, children }: Readonly<RevealProps>) {
  return (
    <div
      className={cn(
        "grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none",
        open ? "grid-rows-[1fr]" : "grid-rows-[0fr] opacity-0",
      )}
    >
      <div className="min-h-0 overflow-hidden">
        <div className={className}>{children}</div>
      </div>
    </div>
  );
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
  disclosure,
  closedCount,
  open = true,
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
  // A child's cells collapse with its family, so their padding moves inside the collapsing element.
  function cellContent(padding: string, content: React.ReactNode) {
    return isChild ? (
      <Reveal open={open} className={padding}>
        {content}
      </Reveal>
    ) : (
      content
    );
  }
  return (
    <TableRow
      data-saved={saved || undefined}
      inert={!open}
      className={cn(
        "hover:bg-accent/70 scroll-mt-28",
        saved && [ARRIVAL_CLASS, "bg-primary/7"],
        className,
      )}
    >
      <TableCell className={cn(isChild && "py-0")}>
        {guide}
        {cellContent(
          "py-2.5",
          // Unpositioned flex wrapper keeps the stretched row button's ::after covering the row.
          <div
            className={cn(
              "flex min-w-0 items-center",
              isChild ? "gap-2.5 ps-[4.125rem]" : "gap-2",
            )}
          >
            {/* A parent's chevron, or an empty slot, keeps names lined up. */}
            {!isChild &&
              (disclosure ?? (
                <span aria-hidden="true" className="size-6 shrink-0" />
              ))}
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
            {closedCount !== undefined && (
              <span className="text-muted-foreground shrink-0">
                · {closedCount}
              </span>
            )}
            {category.isProtected && (
              <span className="bg-muted text-muted-foreground -my-0.5 shrink-0 rounded-full px-2 py-0.5 text-xs font-normal">
                Protected
              </span>
            )}
          </div>,
        )}
      </TableCell>
      {showEntries && (
        <TableCell
          className={cn(
            "text-muted-foreground text-right tabular-nums",
            isChild && "py-0",
          )}
        >
          {cellContent("py-2.5", row.entries)}
        </TableCell>
      )}
      <TableCell
        className={cn("relative z-1 text-right", isChild ? "py-0" : "py-1.5")}
      >
        {cellContent(
          "py-1",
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
          </RowActionsMenu>,
        )}
      </TableCell>
    </TableRow>
  );
}

interface CategoryFamilyRowsProps {
  family: CategoryFamily;
  color: CategoryColor;
  showEntries: boolean;
  savedId: string | undefined;
  open: boolean;
  /** Absent when the family can't collapse: no children, or the Usage filter shows every family open. */
  onOpenChange: ((open: boolean) => void) | undefined;
}

/** A parent and its children read as one block: a guide line joins them and no border crosses it. */
function CategoryFamilyRows({
  family,
  color,
  showEntries,
  savedId,
  open,
  onOpenChange,
}: Readonly<CategoryFamilyRowsProps>) {
  const { children } = family;
  const hasChildren = children.length > 0;
  const { name } = family.category;
  return (
    <>
      <CategoryRow
        row={family}
        parentName={null}
        color={color}
        showEntries={showEntries}
        saved={family.category.id === savedId}
        className={cn(open && hasChildren && "border-b-transparent")}
        closedCount={open ? undefined : children.length}
        disclosure={
          onOpenChange && (
            <button
              type="button"
              aria-expanded={open}
              aria-label={`${open ? "Collapse" : "Expand"} ${name}`}
              onClick={() => onOpenChange(!open)}
              className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/45 relative z-1 -my-1 flex size-6 shrink-0 items-center justify-center rounded-md outline-none focus-visible:ring-[3px]"
            >
              <ChevronRight
                aria-hidden="true"
                className={cn(
                  "size-4 transition-transform duration-200 ease-out motion-reduce:transition-none",
                  open && "rotate-90",
                )}
              />
            </button>
          )
        }
        guide={
          hasChildren && (
            // From below the parent's tile, centred on it: 24px slot + 8px gap + 12px.
            <span
              aria-hidden="true"
              className={cn(
                "bg-border absolute top-[calc(50%+0.75rem)] bottom-0 left-[2.75rem] w-px transition-opacity duration-200 ease-out motion-reduce:transition-none",
                !open && "opacity-0",
              )}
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
            parentName={name}
            color={color}
            showEntries={showEntries}
            saved={child.category.id === savedId}
            open={open}
            className={cn((!open || !last) && "border-b-transparent")}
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
  query = "",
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
  const { collapsed, setOpen: setFamilyOpen } = useCollapsedCategoryFamilies();
  const table = useTable({
    features: dataTableFeatures,
    columns: [...COLUMNS],
    // The rows come from the sections, which the table draws itself.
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

  const hasQuery = foldCategoryName(query).length > 0;
  const sections = useMemo(
    () =>
      buildCategorySections({
        categories,
        usage,
        view,
        query,
        sort: toCategorySort(sorting),
      }),
    [categories, usage, view, query, sorting],
  );
  // Each shown row's id, mapped to its parent's id for a child.
  const parentIdOf = useMemo(
    () =>
      new Map(
        sections.flatMap((section) =>
          section.families.flatMap(
            ({ category, children }): [string, string | undefined][] => [
              [category.id, undefined],
              ...children.map((child): [string, string] => [
                child.category.id,
                category.id,
              ]),
            ],
          ),
        ),
      ),
    [sections],
  );
  const savedId = useDrawerSavedCategoryHighlight([...parentIdOf.keys()]);
  const shownSavedId = savedId && parentIdOf.has(savedId) ? savedId : undefined;
  const savedParentId = shownSavedId && parentIdOf.get(shownSavedId);

  // Usage or search can hide rows inside a family, so it shows every family open; Kind keeps whole families.
  const forceOpen =
    (view.state === "valid" && view.filters.usage !== undefined) || hasQuery;
  const openedForSavedIdRef = useRef<string | undefined>(undefined);
  // A saved child of a closed family opens it for good once; a forced-open view never writes that.
  useEffect(() => {
    if (
      savedParentId &&
      !forceOpen &&
      openedForSavedIdRef.current !== shownSavedId
    ) {
      openedForSavedIdRef.current = shownSavedId;
      setFamilyOpen(savedParentId, true);
    }
  }, [savedParentId, shownSavedId, forceOpen, setFamilyOpen]);
  const savedRowOpen =
    shownSavedId !== undefined &&
    (forceOpen || !savedParentId || !collapsed.has(savedParentId));
  // The whole tree may run past the window, so a saved row is brought into view once it has expanded.
  useEffect(() => {
    const row = savedRowOpen
      ? document
          .querySelector(`[data-category-row="${shownSavedId}"]`)
          ?.closest("tr")
      : undefined;
    if (!row) {
      return;
    }
    // Only the row's own expanding transitions, not its arrival animation.
    const expanding = row
      .getAnimations({ subtree: true })
      .filter((animation) => animation instanceof CSSTransition)
      .map((animation) => animation.finished);
    void Promise.allSettled(expanding).then(() =>
      row.scrollIntoView({ block: "nearest" }),
    );
  }, [shownSavedId, savedRowOpen]);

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
            hasRowActions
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
                {section.families.map((family) => {
                  const { id } = family.category;
                  const canCollapse = !forceOpen && family.children.length > 0;
                  return (
                    <CategoryFamilyRows
                      key={id}
                      family={family}
                      color={colorOf(id)}
                      showEntries={showEntries}
                      savedId={savedId}
                      open={!canCollapse || !collapsed.has(id)}
                      onOpenChange={
                        canCollapse
                          ? (open) => setFamilyOpen(id, open)
                          : undefined
                      }
                    />
                  );
                })}
              </TableBody>
            ))}
          />
          <p className="text-muted-foreground border-t py-3 text-sm tabular-nums">
            {categoryRowCountLabel({
              filtered: view.hasFilters || hasQuery,
              displayedCount,
              totalCount: categories.length,
            })}
          </p>
        </>
      )}
    </div>
  );
}
