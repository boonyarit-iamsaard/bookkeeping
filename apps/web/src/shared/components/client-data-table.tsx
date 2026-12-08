import type {
  PaginationState,
  RowData,
  SortingState,
} from "@tanstack/react-table";
import { functionalUpdate, useTable } from "@tanstack/react-table";
import type * as React from "react";
import { useMemo, useState } from "react";
import type { DataTableColumn, RowProps } from "@/shared/components/data-table";
import {
  DataTableGrid,
  dataTableFeatures,
} from "@/shared/components/data-table";
import {
  columnDefaultsOf,
  DataTableEmptySlot,
  DataTablePaginationBar,
  DataTableToolbar,
  menuColumnsOf,
} from "@/shared/components/data-table-chrome";
import { useStoredColumnVisibility } from "@/shared/components/data-table-columns";
import { TableFooter } from "@/shared/components/ui/table";
import { resolveRevealPageIndex } from "@/shared/helpers/reveal-row-page";

interface ClientDataTableProps<TData extends RowData> {
  /** Names the table for assistive technology. */
  label: string;
  /** Sortable columns opt in with `enableSorting` and a `sortFn`. */
  columns: readonly DataTableColumn<TData>[];
  rows: readonly TData[];
  rowId: (row: TData) => string;
  /** Rows nested under a row; each level sorts among its own siblings. */
  subRows?: (row: TData) => readonly TData[];
  /** Attributes for one row's `tr`, such as a data hook. */
  rowProps?: (row: TData) => RowProps;
  /** A last cell per row, such as its action menu; it sits above the row's stretched link. */
  renderRowActions?: (row: TData) => React.ReactNode;
  /** Rows beneath the body inside `<TableFooter>`, such as a total row. */
  footer?: React.ReactNode;
  /** Where this browser keeps the table's column choice; shows the Columns menu when set. */
  columnsStorageKey?: string;
  /** Content at the toolbar's start, such as the active filters' chips. */
  toolbarStart?: React.ReactNode;
  /** Controls at the toolbar's end, before Columns, such as a Filters popover. */
  toolbarEnd?: React.ReactNode;
  /** With no rows, shown under the toolbar in place of the header, rows and footer. */
  empty?: React.ReactNode;
  /** Sticks the table header under the 64px top bar; requires an `overflow-clip` card wrapper. */
  stickyHeader?: boolean;
  /** Enables client-side pagination with these selectable page sizes. */
  pageSizes?: readonly number[];
  /** Initial page size when `pageSizes` is set; defaults to `pageSizes[0]`. */
  defaultPageSize?: number;
  /** Count label for the pagination footer, such as `"15 wallets"`, or a function of the active page size. */
  rowCountLabel?: string | ((pageSize: number) => string);
  /** Optional summary rendered beside the pagination count, such as Matching balance. */
  footerSummary?: React.ReactNode;
  /** Turns to the page holding this row once it is among `rows`, such as one just saved. */
  revealRowId?: string;
}

function resolveRowCountLabel(
  rowCountLabel: ClientDataTableProps<RowData>["rowCountLabel"],
  counts: Readonly<{ pageSize: number; rowCount: number }>,
): string {
  if (typeof rowCountLabel === "function") {
    return rowCountLabel(counts.pageSize);
  }
  return rowCountLabel ?? String(counts.rowCount);
}

function useClientPagination(
  rows: readonly unknown[],
  initialPageSize: number,
) {
  const [pagination, setPagination] = useState<PaginationState>(() => ({
    pageIndex: 0,
    pageSize: initialPageSize,
  }));
  const [prevRows, setPrevRows] = useState(rows);
  if (prevRows !== rows) {
    setPrevRows(rows);
    if (pagination.pageIndex !== 0) {
      setPagination((current) => ({ ...current, pageIndex: 0 }));
    }
  }
  const resetPageIndex = () => {
    if (pagination.pageIndex !== 0) {
      setPagination((current) => ({ ...current, pageIndex: 0 }));
    }
  };
  return { pagination, setPagination, resetPageIndex };
}

interface UseClientTableOptions<TData extends RowData> {
  columns: readonly DataTableColumn<TData>[];
  rows: readonly TData[];
  rowId: (row: TData) => string;
  subRows?: (row: TData) => readonly TData[];
  columnsStorageKey?: string;
  pageSizes?: readonly number[];
  defaultPageSize?: number;
  revealRowId?: string;
}

function useClientTable<TData extends RowData>({
  columns,
  rows,
  rowId,
  subRows,
  columnsStorageKey,
  pageSizes,
  defaultPageSize,
  revealRowId,
}: Readonly<UseClientTableOptions<TData>>) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const { pagination, setPagination, resetPageIndex } = useClientPagination(
    rows,
    defaultPageSize ?? pageSizes?.[0] ?? 10,
  );
  const [columnVisibility, setColumnVisibility] = useStoredColumnVisibility(
    columnsStorageKey,
    columnDefaultsOf(columns),
  );
  const data = useMemo(() => [...rows], [rows]);
  const paginated = Boolean(pageSizes);
  const table = useTable({
    features: dataTableFeatures,
    columns: [...columns],
    data,
    getRowId: rowId,
    getSubRows: subRows ? (row) => [...subRows(row)] : undefined,
    state: paginated
      ? { sorting, columnVisibility, pagination }
      : { sorting, columnVisibility },
    manualPagination: !paginated,
    // useClientPagination resets the page itself, after which a saved row is revealed.
    autoResetPageIndex: false,
    onSortingChange: (updater) => {
      setSorting(functionalUpdate(updater, sorting));
      if (paginated) {
        resetPageIndex();
      }
    },
    onPaginationChange: paginated
      ? (updater) => setPagination(functionalUpdate(updater, pagination))
      : undefined,
    onColumnVisibilityChange: (updater) =>
      setColumnVisibility(functionalUpdate(updater, columnVisibility)),
    enableMultiSort: false,
    enableSortingRemoval: false,
    defaultColumn: { enableSorting: false, enableHiding: false },
  });
  // A refresh resets to page 1, so the row is revealed again in each new `rows`.
  const [revealed, setRevealed] = useState<{ id: string; rows: unknown }>();
  if (
    paginated &&
    revealRowId &&
    (revealed?.id !== revealRowId || revealed.rows !== rows)
  ) {
    const pageIndex = resolveRevealPageIndex({
      rows: table.getPrePaginatedRowModel().rows,
      revealRowId,
      pageSize: pagination.pageSize,
    });
    if (pageIndex !== undefined) {
      setRevealed({ id: revealRowId, rows });
      setPagination((current) => ({ ...current, pageIndex }));
    }
  }
  return { table, pagination };
}

/**
 * A desktop table for a client-held list, sorted (and optionally paginated) in
 * the browser. Shares its headers, rows, and optional chrome with `DataTable`.
 */
export function ClientDataTable<TData extends RowData>({
  label,
  columns,
  rows,
  rowId,
  subRows,
  rowProps,
  renderRowActions,
  footer,
  columnsStorageKey,
  toolbarStart,
  toolbarEnd,
  empty,
  stickyHeader = false,
  pageSizes,
  defaultPageSize,
  rowCountLabel,
  footerSummary,
  revealRowId,
}: Readonly<ClientDataTableProps<TData>>) {
  const { table, pagination } = useClientTable({
    columns,
    rows,
    rowId,
    subRows,
    columnsStorageKey,
    pageSizes,
    defaultPageSize,
    revealRowId,
  });

  const hasToolbar = Boolean(toolbarStart || toolbarEnd || columnsStorageKey);
  const hasFooter = Boolean(pageSizes);
  const tableElement = (
    <DataTableGrid
      label={label}
      table={table}
      rowProps={rowProps}
      renderRowActions={renderRowActions}
      stickyHeader={stickyHeader}
      footer={footer ? <TableFooter>{footer}</TableFooter> : undefined}
    />
  );

  if (!hasToolbar && !empty && !hasFooter) {
    return tableElement;
  }

  return (
    <div className="flex flex-col">
      {hasToolbar && (
        <DataTableToolbar
          toolbarStart={toolbarStart}
          toolbarEnd={toolbarEnd}
          columns={columnsStorageKey ? menuColumnsOf(table) : undefined}
        />
      )}
      {rows.length === 0 && empty ? (
        <DataTableEmptySlot>{empty}</DataTableEmptySlot>
      ) : (
        <>
          {tableElement}
          {pageSizes && (
            <DataTablePaginationBar
              table={table}
              pagination={pagination}
              rowCount={rows.length}
              rowCountLabel={resolveRowCountLabel(rowCountLabel, {
                pageSize: pagination.pageSize,
                rowCount: rows.length,
              })}
              pageSizes={pageSizes}
              showTotalCountOnly={Boolean(subRows)}
              summary={footerSummary}
            />
          )}
        </>
      )}
    </div>
  );
}
