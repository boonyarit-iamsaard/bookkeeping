// Where the highlight sits in a picker list as arrow keys walk it. A heading
// (a parent shown only for its matching children) and a disabled row are
// listed but never highlighted.

export interface PickerRowState {
  heading?: boolean;
  disabled?: boolean;
}

function canHighlight(row: PickerRowState | undefined): boolean {
  return Boolean(row) && !row?.heading && !row?.disabled;
}

/** The first row that can be picked, or -1 when there is none. */
export function firstActiveIndex(rows: readonly PickerRowState[]): number {
  return rows.findIndex(canHighlight);
}

/** The next pickable row in the step's direction; the same row at either end. */
export function stepActiveIndex(
  rows: readonly PickerRowState[],
  { from, step }: { from: number; step: 1 | -1 },
): number {
  for (
    let index = from + step;
    index >= 0 && index < rows.length;
    index += step
  ) {
    if (canHighlight(rows[index])) {
      return index;
    }
  }
  return from;
}
