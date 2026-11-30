/** Fixed pixel width reserved for the trailing row-actions column. */
export const ROW_ACTIONS_COLUMN_WIDTH = 40;

export interface ColumnSizingMeta {
  /** Fixed pixel width for compact or predictable columns. */
  width?: number;
  /** Minimum pixel width for flexible columns that share remaining space. */
  minWidth?: number;
}

export interface TableColumnLayout {
  fixed: boolean;
  minTableWidth: number | undefined;
}

/**
 * Computes whether a table uses fixed column layout and its total minimum width
 * from the currently visible columns.
 */
export function computeTableColumnLayout(
  columns: readonly (ColumnSizingMeta | undefined)[],
  options: Readonly<{ hasRowActions: boolean }>,
): TableColumnLayout {
  const hasSizing = columns.some(
    (meta) => meta?.width !== undefined || meta?.minWidth !== undefined,
  );
  if (!hasSizing) {
    return { fixed: false, minTableWidth: undefined };
  }
  const columnsWidth = columns.reduce(
    (sum, meta) => sum + (meta?.width ?? meta?.minWidth ?? 0),
    0,
  );
  const actionsWidth = options.hasRowActions ? ROW_ACTIONS_COLUMN_WIDTH : 0;
  return {
    fixed: true,
    minTableWidth: columnsWidth + actionsWidth,
  };
}

/**
 * Reports whether a table's minimum width exceeds its container width beyond a
 * 0.5px subpixel tolerance.
 */
export function isTableOverflowing(
  containerWidth: number,
  minTableWidth: number | undefined,
): boolean {
  return (
    minTableWidth !== undefined &&
    containerWidth > 0 &&
    minTableWidth > containerWidth + 0.5
  );
}
