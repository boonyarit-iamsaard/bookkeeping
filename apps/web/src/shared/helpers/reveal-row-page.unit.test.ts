import { describe, expect, test } from "vitest";
import type { RevealableRow } from "./reveal-row-page";
import { resolveRevealPageIndex } from "./reveal-row-page";

function makeRows(count: number): RevealableRow[] {
  return Array.from({ length: count }, (_, index) => ({ id: `row-${index}` }));
}

describe("resolveRevealPageIndex", () => {
  test("matches a row on page 0 and on a later page", () => {
    const rows = makeRows(15);
    expect(
      resolveRevealPageIndex({ rows, revealRowId: "row-0", pageSize: 10 }),
    ).toBe(0);
    expect(
      resolveRevealPageIndex({ rows, revealRowId: "row-10", pageSize: 10 }),
    ).toBe(1);
    expect(
      resolveRevealPageIndex({ rows, revealRowId: "row-14", pageSize: 10 }),
    ).toBe(1);
  });

  test("returns undefined when revealRowId is absent, rows is empty, or pageSize is invalid", () => {
    const rows = makeRows(5);
    expect(
      resolveRevealPageIndex({ rows, revealRowId: "missing", pageSize: 10 }),
    ).toBeUndefined();
    expect(
      resolveRevealPageIndex({
        rows: [],
        revealRowId: "row-0",
        pageSize: 10,
      }),
    ).toBeUndefined();
    expect(
      resolveRevealPageIndex({ rows, revealRowId: "row-0", pageSize: 0 }),
    ).toBeUndefined();
    expect(
      resolveRevealPageIndex({ rows, revealRowId: "row-0", pageSize: -5 }),
    ).toBeUndefined();
  });
});
