import type {
  PaginationState,
  Table as ReactTable,
  RowData,
} from "@tanstack/react-table";
import {
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import type * as React from "react";
import { useId } from "react";
import type {
  DataTableColumn,
  DataTableFeatures,
} from "@/shared/components/data-table";
import type { MenuColumn } from "@/shared/components/data-table-columns";
import { ColumnsMenu } from "@/shared/components/data-table-columns";
import { Button } from "@/shared/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";
import type { ColumnDefaults } from "@/shared/helpers/column-visibility";
import { pageRangeLabel } from "@/shared/helpers/page-range";

/** Sticks the table header under the 64px top bar and bleeds card colour across its padding. */
export const STICKY_TABLE_HEADER_CLASS =
  "bg-card sticky top-16 z-10 shadow-[-1.5rem_0_0_var(--card),1.5rem_0_0_var(--card)]";

/** Extracts column visibility defaults for columns with explicit ids. */
export function columnDefaultsOf<TData extends RowData>(
  columns: readonly DataTableColumn<TData>[],
): ColumnDefaults[] {
  return columns.flatMap(({ id, enableHiding, meta }) =>
    id
      ? [
          {
            id,
            hideable: enableHiding ?? false,
            hiddenByDefault: meta?.hiddenByDefault ?? false,
          },
        ]
      : [],
  );
}

/** Builds the Columns menu items from a table's leaf columns. */
export function menuColumnsOf<TData extends RowData>(
  table: ReactTable<DataTableFeatures, TData>,
): MenuColumn[] {
  return table.getAllLeafColumns().map((column) => ({
    id: column.id,
    label:
      typeof column.columnDef.header === "string"
        ? column.columnDef.header
        : column.id,
    visible: column.getIsVisible(),
    hideable: column.getCanHide(),
    setVisible: (visible) => column.toggleVisibility(visible),
  }));
}

interface DataTableToolbarProps {
  toolbarStart?: React.ReactNode;
  toolbarEnd?: React.ReactNode;
  columns?: readonly MenuColumn[];
}

/** Shared in-card table toolbar: active filter chips at start, filter/column controls at end. */
export function DataTableToolbar({
  toolbarStart,
  toolbarEnd,
  columns,
}: Readonly<DataTableToolbarProps>) {
  return (
    <div className="flex items-start gap-4 pt-4 pb-1">
      <div className="min-w-0 flex-1 self-center">{toolbarStart}</div>
      <div className="flex shrink-0 items-center gap-2">
        {toolbarEnd}
        {columns && <ColumnsMenu columns={columns} />}
      </div>
    </div>
  );
}

/** In-card slot shown under the toolbar when a table has zero matching rows. */
export function DataTableEmptySlot({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <div className="pt-3 pb-6">{children}</div>;
}

interface DataTablePaginationBarProps<TData extends RowData> {
  table: ReactTable<DataTableFeatures, TData>;
  pagination: Readonly<PaginationState>;
  rowCount: number;
  rowCountLabel: string;
  pageSizes: readonly number[];
  /** Show only `rowCountLabel` instead of a page range (e.g., for tree tables paginated by parent). */
  showTotalCountOnly?: boolean;
  summary?: React.ReactNode;
}

/** Shared table pagination footer: range count, optional summary, page size, and page controls. */
export function DataTablePaginationBar<TData extends RowData>({
  table,
  pagination,
  rowCount,
  rowCountLabel,
  pageSizes,
  showTotalCountOnly = false,
  summary,
}: Readonly<DataTablePaginationBarProps<TData>>) {
  const pageSizeLabelId = useId();
  const pageCount = Math.max(table.getPageCount(), 1);
  const canPreviousPage = table.getCanPreviousPage();
  const canNextPage = table.getCanNextPage();
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t py-3">
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <p className="text-muted-foreground text-sm tabular-nums">
          {showTotalCountOnly
            ? rowCountLabel
            : pageRangeLabel(pagination, { rowCount, rowCountLabel })}
        </p>
        {summary}
      </div>
      <div className="ml-auto flex items-center gap-4">
        <div className="flex items-center gap-2">
          <span id={pageSizeLabelId} className="text-muted-foreground text-sm">
            Rows per page
          </span>
          <Select
            value={String(pagination.pageSize)}
            onValueChange={(size) => size && table.setPageSize(Number(size))}
          >
            <SelectTrigger aria-labelledby={pageSizeLabelId} className="w-20">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {pageSizes.map((size) => (
                <SelectItem
                  key={size}
                  value={String(size)}
                  label={String(size)}
                >
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <p className="text-sm font-medium tabular-nums" aria-live="polite">
          Page {pagination.pageIndex + 1} of {pageCount}
        </p>
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="First page"
            disabled={!canPreviousPage}
            onClick={() => table.firstPage()}
          >
            <ChevronFirst aria-hidden="true" strokeWidth={1.75} />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Previous page"
            disabled={!canPreviousPage}
            onClick={() => table.previousPage()}
          >
            <ChevronLeft aria-hidden="true" strokeWidth={1.75} />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Next page"
            disabled={!canNextPage}
            onClick={() => table.nextPage()}
          >
            <ChevronRight aria-hidden="true" strokeWidth={1.75} />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Last page"
            disabled={!canNextPage}
            onClick={() => table.lastPage()}
          >
            <ChevronLast aria-hidden="true" strokeWidth={1.75} />
          </Button>
        </div>
      </div>
    </div>
  );
}
