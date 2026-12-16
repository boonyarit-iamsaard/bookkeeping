import { describe, expect, test } from "vitest";
import {
  changeHistoryFilter,
  toggleHistoryTableTag,
  toggleHistoryTag,
} from "./history-filter-change";

const COFFEE = "00000000-0000-4000-8000-000000000003";
const SNACKS = "00000000-0000-4000-8000-000000000004";
const WALLET = "00000000-0000-4000-8000-000000000001";
const CATEGORY = "00000000-0000-4000-8000-000000000002";

describe("changing one history filter", () => {
  test("sets the value and keeps the other filters", () => {
    expect(
      changeHistoryFilter(
        { type: "expense", tagId: [COFFEE] },
        { key: "from", value: "2026-09-01" },
      ),
    ).toEqual({ type: "expense", tagId: [COFFEE], from: "2026-09-01" });
  });

  test("an empty value lifts just that filter", () => {
    expect(
      changeHistoryFilter(
        { type: "expense", from: "2026-09-01" },
        { key: "type", value: "" },
      ),
    ).toEqual({ from: "2026-09-01" });
  });
});

describe("toggling a tag", () => {
  test("adds a tag not yet chosen, after those that are", () => {
    expect(toggleHistoryTag({ tagId: [COFFEE] }, SNACKS)).toEqual({
      tagId: [COFFEE, SNACKS],
    });
  });

  test("removing the last chosen tag drops the filter", () => {
    expect(
      toggleHistoryTag({ type: "expense", tagId: [COFFEE] }, COFFEE),
    ).toEqual({ type: "expense" });
  });
});

describe("toggling a table tag chip", () => {
  test("adds a tag on top of all active filters, keeps table settings, and resets page and notices", () => {
    expect(
      toggleHistoryTableTag(
        {
          from: "2026-09-01",
          to: "2026-09-30",
          walletId: WALLET,
          type: "expense",
          categoryId: CATEGORY,
          tagId: [COFFEE],
          page: 2,
          pageSize: 10,
          sort: "amount",
          order: "asc",
          created: "tx-1",
          deleted: 1,
          corrected: 1,
        },
        SNACKS,
      ),
    ).toEqual({
      from: "2026-09-01",
      to: "2026-09-30",
      walletId: WALLET,
      type: "expense",
      categoryId: CATEGORY,
      tagId: [COFFEE, SNACKS],
      pageSize: 10,
      sort: "amount",
      order: "asc",
    });
  });

  test("toggles off an already chosen tag while keeping other tags, filters, and resetting page", () => {
    expect(
      toggleHistoryTableTag(
        {
          from: "2026-09-01",
          type: "expense",
          tagId: [COFFEE, SNACKS],
          page: 3,
          pageSize: 10,
        },
        COFFEE,
      ),
    ).toEqual({
      from: "2026-09-01",
      type: "expense",
      tagId: [SNACKS],
      pageSize: 10,
    });
  });

  test("drops tagId when toggling off the only chosen tag while preserving other filters", () => {
    expect(
      toggleHistoryTableTag(
        {
          from: "2026-09-01",
          walletId: WALLET,
          type: "expense",
          tagId: [COFFEE],
          page: 2,
        },
        COFFEE,
      ),
    ).toEqual({
      from: "2026-09-01",
      walletId: WALLET,
      type: "expense",
    });
  });
});
