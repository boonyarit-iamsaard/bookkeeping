import { describe, expect, test } from "vitest";
import type { RevealableRow } from "./reveal-row-page";
import { resolveRevealPageIndex } from "./reveal-row-page";

function makeRows(count: number): RevealableRow[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `parent-${index}`,
    subRows: [
      {
        id: `child-${index}-a`,
        subRows: [{ id: `grandchild-${index}-a-1` }],
      },
      { id: `child-${index}-b` },
    ],
  }));
}

describe("resolveRevealPageIndex", () => {
  test("matches a top-level row on page 0 and on a later page", () => {
    const rows = makeRows(15);
    expect(
      resolveRevealPageIndex({ rows, revealRowId: "parent-0", pageSize: 10 }),
    ).toBe(0);
    expect(
      resolveRevealPageIndex({ rows, revealRowId: "parent-10", pageSize: 10 }),
    ).toBe(1);
    expect(
      resolveRevealPageIndex({ rows, revealRowId: "parent-14", pageSize: 10 }),
    ).toBe(1);
  });

  test("matches a nested child row and returns its parent group's page index", () => {
    const rows = makeRows(15);
    expect(
      resolveRevealPageIndex({
        rows,
        revealRowId: "child-2-b",
        pageSize: 10,
      }),
    ).toBe(0);
    expect(
      resolveRevealPageIndex({
        rows,
        revealRowId: "child-12-a",
        pageSize: 10,
      }),
    ).toBe(1);
  });

  test("matches deeply nested subRows", () => {
    const rows = makeRows(15);
    expect(
      resolveRevealPageIndex({
        rows,
        revealRowId: "grandchild-11-a-1",
        pageSize: 10,
      }),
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
        revealRowId: "parent-0",
        pageSize: 10,
      }),
    ).toBeUndefined();
    expect(
      resolveRevealPageIndex({ rows, revealRowId: "parent-0", pageSize: 0 }),
    ).toBeUndefined();
    expect(
      resolveRevealPageIndex({ rows, revealRowId: "parent-0", pageSize: -5 }),
    ).toBeUndefined();
  });
});
