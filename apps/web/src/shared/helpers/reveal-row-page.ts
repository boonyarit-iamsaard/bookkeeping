export interface RevealableRow {
  readonly id: string;
  readonly subRows?: readonly RevealableRow[];
}

interface ResolveRevealPageIndexOptions {
  rows: readonly RevealableRow[];
  revealRowId: string;
  pageSize: number;
}

function rowMatchesId(row: Readonly<RevealableRow>, targetId: string): boolean {
  if (row.id === targetId) {
    return true;
  }
  return Boolean(row.subRows?.some((subRow) => rowMatchesId(subRow, targetId)));
}

/**
 * Finds the zero-based page index containing `revealRowId`, matching both
 * top-level rows and any nested `subRows` under them.
 */
export function resolveRevealPageIndex({
  rows,
  revealRowId,
  pageSize,
}: Readonly<ResolveRevealPageIndexOptions>): number | undefined {
  if (pageSize <= 0 || rows.length === 0) {
    return undefined;
  }
  const index = rows.findIndex((row) => rowMatchesId(row, revealRowId));
  return index >= 0 ? Math.floor(index / pageSize) : undefined;
}
