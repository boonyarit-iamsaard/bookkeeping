import { describe, expect, test } from "vitest";
import {
  computeTableColumnLayout,
  isTableOverflowing,
  ROW_ACTIONS_COLUMN_WIDTH,
} from "./table-column-sizing";

describe("computeTableColumnLayout", () => {
  test("returns unfixed layout when no column declares width or minWidth", () => {
    expect(
      computeTableColumnLayout([undefined, {}, undefined], {
        hasRowActions: true,
      }),
    ).toEqual({
      fixed: false,
      minTableWidth: undefined,
    });
  });

  test("sums width and minWidth across visible columns without row actions", () => {
    expect(
      computeTableColumnLayout(
        [{ width: 108 }, { width: 48 }, { minWidth: 200 }, { width: 132 }],
        { hasRowActions: false },
      ),
    ).toEqual({
      fixed: true,
      minTableWidth: 488,
    });
  });

  test("adds the row actions column width when hasRowActions is true", () => {
    expect(
      computeTableColumnLayout([{ width: 100 }, { minWidth: 200 }], {
        hasRowActions: true,
      }),
    ).toEqual({
      fixed: true,
      minTableWidth: 300 + ROW_ACTIONS_COLUMN_WIDTH,
    });
  });

  test("prefers width over minWidth when both are present and updates dynamically when columns change", () => {
    const withOptional = computeTableColumnLayout(
      [{ width: 100, minWidth: 80 }, { minWidth: 200 }, { minWidth: 180 }],
      { hasRowActions: true },
    );
    const withoutOptional = computeTableColumnLayout(
      [{ width: 100, minWidth: 80 }, { minWidth: 200 }],
      { hasRowActions: true },
    );
    expect(withOptional.minTableWidth).toBe(480 + ROW_ACTIONS_COLUMN_WIDTH);
    expect(withoutOptional.minTableWidth).toBe(300 + ROW_ACTIONS_COLUMN_WIDTH);
  });
});

describe("isTableOverflowing", () => {
  test("returns false when minTableWidth is undefined or containerWidth is non-positive", () => {
    expect(isTableOverflowing(800, undefined)).toBe(false);
    expect(isTableOverflowing(0, 852)).toBe(false);
    expect(isTableOverflowing(-10, 852)).toBe(false);
  });

  test("absorbs up to 0.5px subpixel rounding before reporting overflow", () => {
    expect(isTableOverflowing(852, 852)).toBe(false);
    expect(isTableOverflowing(852, 852.5)).toBe(false);
    expect(isTableOverflowing(852, 852.6)).toBe(true);
  });
});
