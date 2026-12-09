export interface RevealableRow {
  readonly id: string;
}

interface ResolveRevealPageIndexOptions {
  rows: readonly RevealableRow[];
  revealRowId: string;
  pageSize: number;
}

/** Finds the zero-based page index containing the row `revealRowId`. */
export function resolveRevealPageIndex({
  rows,
  revealRowId,
  pageSize,
}: Readonly<ResolveRevealPageIndexOptions>): number | undefined {
  if (pageSize <= 0 || rows.length === 0) {
    return undefined;
  }
  const index = rows.findIndex((row) => row.id === revealRowId);
  return index >= 0 ? Math.floor(index / pageSize) : undefined;
}
