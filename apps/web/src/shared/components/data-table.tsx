import type {
  CellData,
  ColumnDef,
  Header,
  PaginationState,
  Table as ReactTable,
  RowData,
  SortingState,
  TableFeatures,
} from "@tanstack/react-table";
import {
  columnVisibilityFeature,
  createColumnHelper,
  createPaginatedRowModel,
  createSortedRowModel,
  FlexRender,
  functionalUpdate,
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import type * as React from "react";
import { useEffect, useRef, useState } from "react";
import {
  columnDefaultsOf,
  DataTableEmptySlot,
  DataTablePaginationBar,
  DataTableToolbar,
  menuColumnsOf,
  STICKY_TABLE_HEADER_CLASS,
} from "@/shared/components/data-table-chrome";
import { useStoredColumnVisibility } from "@/shared/components/data-table-columns";
import { buttonVariants } from "@/shared/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/components/ui/table";
import { cn } from "@/shared/helpers/cn";
import {
  computeTableColumnLayout,
  isTableOverflowing,
  ROW_ACTIONS_COLUMN_WIDTH,
} from "@/shared/helpers/table-column-sizing";

declare module "@tanstack/react-table" {
  interface ColumnMeta<
    in out TFeatures extends TableFeatures,
    in out TData extends RowData,
    TValue extends CellData = CellData,
  > {
    /** Figures sit at the column's end, header included. */
    align?: "end";
    /** Takes the table's spare width and truncates first when there is none. */
    grow?: true;
    /** Fixed pixel width for compact or predictable columns under fixed layout. */
    width?: number;
    /** Minimum pixel width for flexible columns sharing remaining space under fixed layout. */
    minWidth?: number;
    /** Drops out when the table sits in a narrow card container. */
    secondary?: true;
    /** An optional column the owner must choose to show. */
    hiddenByDefault?: true;
    /** The header names the column for screen readers only, as over icons. */
    srOnlyHeader?: true;
  }
}

/** A column a narrow dashboard card drops, so no figure beside it clips. */
export const SECONDARY_COLUMN = "@max-sm:hidden";

// The sorted and paginated row models serve `ClientDataTable`; `manualSorting` / `manualPagination` leave them idle here.
const features = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  columnVisibilityFeature,
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
});

export type DataTableFeatures = typeof features;
export { features as dataTableFeatures };

export type DataTableColumn<TData extends RowData> = ColumnDef<
  DataTableFeatures,
  TData,
  // biome-ignore lint/suspicious/noExplicitAny: a column list mixes value types, as react-table's own examples do.
  any
>;

/** The column helper for a data table's rows. */
export function dataTableColumns<TData extends RowData>() {
  return createColumnHelper<DataTableFeatures, TData>();
}

/** A row's `tr` attributes, including data hooks. */
export type RowProps = React.ComponentProps<"tr"> &
  Partial<Record<`data-${string}`, boolean>>;

interface DataTableProps<TData extends RowData> {
  /** Names the table for assistive technology. */
  label: string;
  columns: readonly DataTableColumn<TData>[];
  rows: readonly TData[];
  rowId: (row: TData) => string;
  /** Attributes for one row's `tr`, such as a data hook or a highlight; every row highlights on hover. */
  rowProps?: (row: TData) => RowProps;
  /** The server's order: one column, ascending or descending. */
  sorting: SortingState;
  onSortingChange: (sorting: SortingState) => void;
  /** The server's page, from index 0. */
  pagination: PaginationState;
  onPaginationChange: (pagination: PaginationState) => void;
  pageSizes: readonly number[];
  /** Every row the server holds across all pages. */
  rowCount: number;
  /** The footer's count, such as "120 transactions"; past one page it follows "11–20 of". */
  rowCountLabel: string;
  /** Where this browser keeps the table's column choice; columns opt in with `enableHiding`. */
  columnsStorageKey: string;
  /** Content at the toolbar's start, such as the active filters' chips. */
  toolbarStart?: React.ReactNode;
  /** Controls at the toolbar's end, before Columns, such as a Filters popover. */
  toolbarEnd?: React.ReactNode;
  /** With no rows, shown under the toolbar in place of the header, rows and footer, such as a no-match message. */
  empty?: React.ReactNode;
  /** A last cell per row, such as its action menu; it sits above the row's stretched link. */
  renderRowActions?: (row: TData) => React.ReactNode;
}

/** The classes a column's meta sets, the same for its header and its cells. */
function columnMetaClass(
  meta: Readonly<{ align?: "end"; grow?: true; secondary?: true }> | undefined,
  options?: Readonly<{ fixed?: boolean }>,
) {
  return cn(
    meta?.align === "end" && "text-right",
    meta?.grow && !options?.fixed && "w-full max-w-0",
    meta?.secondary && SECONDARY_COLUMN,
  );
}

/** Tracks whether a fixed-layout table's minimum width exceeds its container. */
export function useTableHorizontalOverflow(minTableWidth: number | undefined) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [overflows, setOverflows] = useState(false);

  useEffect(() => {
    if (minTableWidth === undefined) {
      setOverflows(false);
      return;
    }
    const element = containerRef.current;
    if (!element) {
      return;
    }
    const update = () => {
      setOverflows(isTableOverflowing(element.clientWidth, minTableWidth));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [minTableWidth]);

  return {
    containerRef,
    overflows: minTableWidth !== undefined && overflows,
  };
}

interface DataTableColGroupProps<TData extends RowData> {
  table: ReactTable<DataTableFeatures, TData>;
  hasRowActions?: boolean;
}

/** Column widths for a `table-layout: fixed` table, derived from visible column meta. */
export function DataTableColGroup<TData extends RowData>({
  table,
  hasRowActions = false,
}: Readonly<DataTableColGroupProps<TData>>) {
  return (
    <colgroup>
      {table.getVisibleLeafColumns().map((column) => (
        <col
          key={column.id}
          style={
            column.columnDef.meta?.width
              ? { width: `${column.columnDef.meta.width}px` }
              : undefined
          }
        />
      ))}
      {hasRowActions && (
        <col style={{ width: `${ROW_ACTIONS_COLUMN_WIDTH}px` }} />
      )}
    </colgroup>
  );
}

const SORT_GLYPHS = { asc: ArrowUp, desc: ArrowDown };
const ARIA_SORTS = { asc: "ascending", desc: "descending" } as const;

function SortGlyph({ sorted }: Readonly<{ sorted: false | "asc" | "desc" }>) {
  const Glyph = sorted ? SORT_GLYPHS[sorted] : ChevronsUpDown;
  return (
    <Glyph
      aria-hidden="true"
      strokeWidth={1.75}
      className={cn("size-3.5", !sorted && "opacity-60")}
    />
  );
}

export function HeaderCell<TData extends RowData>({
  header,
  fixed = false,
}: Readonly<{
  header: Header<DataTableFeatures, TData, unknown>;
  fixed?: boolean;
}>) {
  const { column } = header;
  const sorted = column.getIsSorted();
  const end = column.columnDef.meta?.align === "end";
  const content = <FlexRender header={header} />;
  const label = column.columnDef.meta?.srOnlyHeader ? (
    <span className="sr-only">
      <FlexRender header={header} />
    </span>
  ) : (
    content
  );
  return (
    <TableHead
      aria-sort={sorted ? ARIA_SORTS[sorted] : undefined}
      className={columnMetaClass(column.columnDef.meta, { fixed })}
    >
      {column.getCanSort() ? (
        <button
          type="button"
          onClick={column.getToggleSortingHandler()}
          // Merged, so the header's weight and Slate beat the Ghost button's.
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            // The label keeps the column's text edge.
            "text-muted-foreground -mx-2 px-2 font-medium",
            sorted && "text-foreground",
            end && "flex-row-reverse",
          )}
        >
          {content}
          <SortGlyph sorted={sorted} />
        </button>
      ) : (
        label
      )}
    </TableHead>
  );
}

interface CompactDataTableProps<TData extends RowData> {
  /** Names the table for assistive technology. */
  label: string;
  columns: readonly DataTableColumn<TData>[];
  rows: readonly TData[];
  rowId: (row: TData) => string;
  /** Attributes for one row's `tr`, such as a data hook or a highlight. */
  rowProps?: (row: TData) => RowProps;
}

interface DataTableBodyProps<TData extends RowData>
  extends Pick<DataTableProps<TData>, "renderRowActions"> {
  table: ReactTable<DataTableFeatures, TData>;
  rowProps: CompactDataTableProps<TData>["rowProps"];
  fixed?: boolean;
}

export function DataTableBody<TData extends RowData>({
  table,
  rowProps,
  renderRowActions,
  fixed = false,
}: Readonly<DataTableBodyProps<TData>>) {
  return (
    <TableBody>
      {table.getRowModel().rows.map((row) => {
        const props = rowProps?.(row.original);
        return (
          <TableRow
            key={row.id}
            {...props}
            className={cn("hover:bg-accent/70", props?.className)}
          >
            {row.getVisibleCells().map((cell) => (
              <TableCell
                key={cell.id}
                className={columnMetaClass(cell.column.columnDef.meta, {
                  fixed,
                })}
              >
                <FlexRender cell={cell} />
              </TableCell>
            ))}
            {renderRowActions && (
              <TableCell
                className={cn(
                  "relative z-1 py-1.5 text-right",
                  !fixed && "w-px",
                )}
              >
                {renderRowActions(row.original)}
              </TableCell>
            )}
          </TableRow>
        );
      })}
    </TableBody>
  );
}

/** The header rows, with an unlabelled last head above the row actions. */
export function DataTableHeaderRows<TData extends RowData>({
  table,
  hasRowActions = false,
  fixed = false,
}: Readonly<{
  table: ReactTable<DataTableFeatures, TData>;
  hasRowActions?: boolean;
  fixed?: boolean;
}>) {
  return table.getHeaderGroups().map((group) => (
    <TableRow key={group.id}>
      {group.headers.map((header) => (
        <HeaderCell key={header.id} header={header} fixed={fixed} />
      ))}
      {hasRowActions && (
        <TableHead className={fixed ? undefined : "w-px"}>
          <span className="sr-only">Actions</span>
        </TableHead>
      )}
    </TableRow>
  ));
}

function resolveTableContainerClassName(
  options: Readonly<{ stickyHeader: boolean; overflows: boolean }>,
) {
  if (!options.stickyHeader) {
    return undefined;
  }
  return options.overflows ? "overflow-x-auto" : "overflow-x-visible";
}

interface DataTableGridBaseProps<TData extends RowData> {
  label: string;
  table: ReactTable<DataTableFeatures, TData>;
  stickyHeader?: boolean;
  footer?: React.ReactNode;
}

/** The grid draws the table's own rows. */
interface DataTableGridRowsProps<TData extends RowData>
  extends DataTableGridBaseProps<TData> {
  rowProps: CompactDataTableProps<TData>["rowProps"];
  renderRowActions?: (row: TData) => React.ReactNode;
  body?: undefined;
}

/** Table bodies in place of the table's own rows, such as grouped sections; they draw their own cells. */
interface DataTableGridBodyProps<TData extends RowData>
  extends DataTableGridBaseProps<TData> {
  body: readonly React.ReactElement[];
  /** Keeps a last column for each row's own action menu. */
  hasRowActions: boolean;
}

type DataTableGridProps<TData extends RowData> =
  | DataTableGridRowsProps<TData>
  | DataTableGridBodyProps<TData>;

/** Shared table grid with fixed-column sizing, sticky-header/overflow switching, and optional footer. */
export function DataTableGrid<TData extends RowData>(
  props: Readonly<DataTableGridProps<TData>>,
) {
  const { label, table, stickyHeader = false, footer } = props;
  const hasRowActions =
    props.body === undefined
      ? Boolean(props.renderRowActions)
      : props.hasRowActions;
  const layout = computeTableColumnLayout(
    table.getVisibleLeafColumns().map((column) => column.columnDef.meta),
    { hasRowActions },
  );
  const { containerRef, overflows } = useTableHorizontalOverflow(
    layout.minTableWidth,
  );
  const shouldStick = stickyHeader && !overflows;
  const containerClassName = resolveTableContainerClassName({
    stickyHeader,
    overflows,
  });
  return (
    <Table
      aria-label={label}
      containerRef={containerRef}
      containerClassName={containerClassName}
      className={layout.fixed ? "table-fixed" : undefined}
      style={
        layout.minTableWidth
          ? { minWidth: `${layout.minTableWidth}px` }
          : undefined
      }
    >
      {layout.fixed && (
        <DataTableColGroup table={table} hasRowActions={hasRowActions} />
      )}
      <TableHeader
        className={shouldStick ? STICKY_TABLE_HEADER_CLASS : undefined}
      >
        <DataTableHeaderRows
          table={table}
          hasRowActions={hasRowActions}
          fixed={layout.fixed}
        />
      </TableHeader>
      {props.body === undefined ? (
        <DataTableBody
          table={table}
          rowProps={props.rowProps}
          renderRowActions={props.renderRowActions}
          fixed={layout.fixed}
        />
      ) : (
        props.body
      )}
      {footer}
    </Table>
  );
}

/**
 * A data table's columns and rows alone, for a short excerpt such as Home's
 * recent rows: no sorting, paging or footer, and the header scrolls with it.
 */
export function CompactDataTable<TData extends RowData>({
  label,
  columns,
  rows,
  rowId,
  rowProps,
}: Readonly<CompactDataTableProps<TData>>) {
  const table = useTable({
    features,
    columns: [...columns],
    data: [...rows],
    getRowId: rowId,
    enableSorting: false,
  });
  return (
    <Table aria-label={label}>
      <TableHeader>
        <DataTableHeaderRows table={table} />
      </TableHeader>
      <DataTableBody table={table} rowProps={rowProps} />
    </Table>
  );
}

/**
 * A desktop table that sorts and pages on the server: sortable headers, a
 * header row that stays in view, and a footer with the row count, rows per
 * page, and "Page X of Y" with first, previous, next and last.
 */
export function DataTable<TData extends RowData>({
  label,
  columns,
  rows,
  rowId,
  rowProps,
  sorting,
  onSortingChange,
  pagination,
  onPaginationChange,
  pageSizes,
  rowCount,
  rowCountLabel,
  columnsStorageKey,
  toolbarStart,
  toolbarEnd,
  empty,
  renderRowActions,
}: Readonly<DataTableProps<TData>>) {
  const [columnVisibility, setColumnVisibility] = useStoredColumnVisibility(
    columnsStorageKey,
    columnDefaultsOf(columns),
  );
  const table = useTable({
    features,
    columns: [...columns],
    data: [...rows],
    getRowId: rowId,
    state: { sorting, pagination, columnVisibility },
    onColumnVisibilityChange: (updater) =>
      setColumnVisibility(functionalUpdate(updater, columnVisibility)),
    onSortingChange: (updater) =>
      onSortingChange(functionalUpdate(updater, sorting)),
    onPaginationChange: (updater) =>
      onPaginationChange(functionalUpdate(updater, pagination)),
    manualSorting: true,
    manualPagination: true,
    rowCount,
    enableMultiSort: false,
    enableSortingRemoval: false,
    // An unsorted column's first click reads largest or newest first.
    sortDescFirst: true,
    defaultColumn: { enableSorting: false, enableHiding: false },
  });
  return (
    <div className="flex flex-col">
      <DataTableToolbar
        toolbarStart={toolbarStart}
        toolbarEnd={toolbarEnd}
        columns={menuColumnsOf(table)}
      />
      {rows.length === 0 && empty ? (
        <DataTableEmptySlot>{empty}</DataTableEmptySlot>
      ) : (
        <>
          {/* Stick under the 64px top bar when columns fit; scroll horizontally otherwise. */}
          <DataTableGrid
            label={label}
            table={table}
            rowProps={rowProps}
            renderRowActions={renderRowActions}
            stickyHeader
          />
          <DataTablePaginationBar
            table={table}
            pagination={pagination}
            rowCount={rowCount}
            rowCountLabel={rowCountLabel}
            pageSizes={pageSizes}
          />
        </>
      )}
    </div>
  );
}
