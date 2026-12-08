import { Dialog } from "@base-ui/react/dialog";
import type { CategorySummary } from "@bookkeeping/domain/categories";
import { Link } from "@tanstack/react-router";
import { sortFn_basic, sortFn_text } from "@tanstack/react-table";
import type * as React from "react";
import { useMemo } from "react";
import type { CategoryColor } from "@/features/categories/category-color";
import type { FilteredCategoryGroup } from "@/features/categories/category-filters";
import { countDisplayedCategories } from "@/features/categories/category-filters";
import {
  CATEGORY_KIND_LABELS,
  categoryRowCountLabel,
} from "@/features/categories/category-labels";
import {
  CategoryIcon,
  CategoryTile,
} from "@/features/categories/components/category-icon";
import type { EditResult } from "@/features/categories/components/edit-category-sheet";
import { EditCategorySheet } from "@/features/categories/components/edit-category-sheet";
import { EditCategoryFormDesktop } from "@/features/categories/screens/edit-category-form.desktop";
import { ClientDataTable } from "@/shared/components/client-data-table";
import type { DataTableColumn } from "@/shared/components/data-table";
import { dataTableColumns } from "@/shared/components/data-table";
import { RowActionsMenu } from "@/shared/components/row-actions-menu";
import {
  DropdownMenuItem,
  DropdownMenuLinkItem,
} from "@/shared/components/ui/dropdown-menu";
import { tableRowLinkClass } from "@/shared/components/ui/table";
import { cn } from "@/shared/helpers/cn";
import { useEditingRow } from "@/shared/hooks/use-editing-row";

const CATEGORY_PAGE_SIZES = [10, 25, 50] as const;
const DEFAULT_CATEGORY_PAGE_SIZE = 10;

interface CategoryDataTableProps {
  groups: readonly FilteredCategoryGroup[];
  totalCategoryCount: number;
  filtered: boolean;
  colorOf: (categoryId: string) => CategoryColor;
  /** Current entry counts by category id; absent means none. */
  usage: Readonly<Record<string, number>>;
  onDone: (result: Readonly<EditResult>) => void;
  toolbarStart?: React.ReactNode;
  toolbarEnd?: React.ReactNode;
  empty?: React.ReactNode;
}

/** A category as a row: its children nest under it, each level sorted among its own. */
interface CategoryRow {
  category: CategorySummary;
  color: CategoryColor;
  parentName: string | null;
  childCount: number;
  entries: number;
  children: readonly CategoryRow[];
}

const column = dataTableColumns<CategoryRow>();

function categoryColumns(
  onEdit: (row: CategoryRow) => void,
): readonly DataTableColumn<CategoryRow>[] {
  return [
    column.accessor((row) => row.category.name, {
      id: "name",
      header: "Category",
      enableSorting: true,
      enableHiding: false,
      sortFn: sortFn_text,
      meta: { minWidth: 240 },
      cell: ({ row }) => {
        const isChild = row.depth > 0;
        const { category, color } = row.original;
        return (
          // Unpositioned flex wrapper keeps the stretched row button's ::after covering the row.
          <div
            className={cn(
              "flex min-w-0 items-center gap-2.5",
              isChild && "ms-8",
            )}
          >
            <CategoryTile
              color={color}
              className="-my-0.5 size-6 rounded-md [&_svg]:size-3.5"
            >
              <CategoryIcon iconId={category.iconId} />
            </CategoryTile>
            <button
              type="button"
              data-category-row={category.id}
              title={category.name}
              onClick={() => onEdit(row.original)}
              className={cn(
                tableRowLinkClass,
                "min-w-0 truncate text-left",
                isChild ? "font-normal" : "font-semibold",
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
        );
      },
    }),
    column.accessor((row) => CATEGORY_KIND_LABELS[row.category.kind], {
      id: "kind",
      header: "Kind",
      enableSorting: true,
      enableHiding: true,
      sortFn: sortFn_text,
      meta: { width: 120 },
      cell: ({ getValue }) => (
        <span className="whitespace-nowrap">{getValue()}</span>
      ),
    }),
    column.accessor("entries", {
      id: "entries",
      header: "Entries",
      enableSorting: true,
      enableHiding: true,
      sortFn: sortFn_basic,
      meta: { align: "end", width: 112 },
      cell: ({ getValue }) => (
        <span className="text-muted-foreground tabular-nums">{getValue()}</span>
      ),
    }),
  ];
}

/** Unified, filterable, sortable, parent-group-paginated Categories table. */
export function CategoryDataTable({
  groups,
  totalCategoryCount,
  filtered,
  colorOf,
  usage,
  onDone,
  toolbarStart,
  toolbarEnd,
  empty,
}: Readonly<CategoryDataTableProps>) {
  const editing = useEditingRow<CategoryRow>();
  const edited = editing.row;

  // Stable rows keep the current page across opening/closing the Edit dialog.
  const rows = useMemo(
    () =>
      groups.map(({ parent, children, totalChildCount }): CategoryRow => {
        const color = colorOf(parent.id);
        return {
          category: parent,
          color,
          parentName: null,
          childCount: totalChildCount,
          entries: usage[parent.id] ?? 0,
          children: children.map((child) => ({
            category: child,
            color,
            parentName: parent.name,
            childCount: 0,
            entries: usage[child.id] ?? 0,
            children: [],
          })),
        };
      }),
    [groups, colorOf, usage],
  );

  const columns = useMemo(() => categoryColumns(editing.edit), [editing.edit]);

  const displayedCount = countDisplayedCategories(groups);

  return (
    <>
      <ClientDataTable
        label="Categories"
        columns={columns}
        rows={rows}
        rowId={(row) => row.category.id}
        subRows={(row) => row.children}
        columnsStorageKey="bookkeeping.categories-columns"
        stickyHeader
        pageSizes={CATEGORY_PAGE_SIZES}
        defaultPageSize={DEFAULT_CATEGORY_PAGE_SIZE}
        rowCountLabel={categoryRowCountLabel({
          filtered,
          displayedCount,
          totalCount: totalCategoryCount,
        })}
        toolbarStart={toolbarStart}
        toolbarEnd={toolbarEnd}
        empty={empty}
        renderRowActions={(row) => (
          <RowActionsMenu record={row.category.name}>
            <DropdownMenuItem onClick={() => editing.edit(row)}>
              Edit
            </DropdownMenuItem>
            <DropdownMenuLinkItem
              render={
                <Link
                  to="/transactions"
                  search={{ categoryId: row.category.id }}
                />
              }
            >
              View transactions
            </DropdownMenuLinkItem>
          </RowActionsMenu>
        )}
      />
      <Dialog.Root {...editing.rootProps}>
        {edited && (
          <EditCategorySheet
            formComponent={EditCategoryFormDesktop}
            category={edited.category}
            color={edited.color}
            removal={{
              parentName: edited.parentName,
              childCount: edited.childCount,
              entries: edited.entries,
            }}
            onDone={(result) => {
              editing.close();
              onDone(result);
            }}
            onCancel={editing.close}
          />
        )}
      </Dialog.Root>
    </>
  );
}
