import type { Table as ReactTable, RowData } from "@tanstack/react-table";
import type * as React from "react";
import type {
  DataTableColumn,
  DataTableFeatures,
} from "@/shared/components/data-table";
import type { MenuColumn } from "@/shared/components/data-table-columns";
import { ColumnsMenu } from "@/shared/components/data-table-columns";
import type { ColumnDefaults } from "@/shared/helpers/column-visibility";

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
