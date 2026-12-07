import { describe, expect, test } from "vitest";
import { historySearchSchema } from "./history-schema";

const WALLET_ID = "00000000-0000-4000-8000-000000000001";
const COFFEE = "00000000-0000-4000-8000-000000000003";
const SNACKS = "00000000-0000-4000-8000-000000000004";

describe("history search", () => {
  test("keeps text values and drops empty controls", () => {
    expect(
      historySearchSchema.parse({
        from: "2026-09-01",
        to: "",
        walletId: WALLET_ID,
        categoryId: undefined,
        page: "2",
        created: "",
        unrelated: "x",
      }),
    ).toEqual({
      from: "2026-09-01",
      walletId: WALLET_ID,
      page: 2,
    });
  });

  test("keeps the text of a value the router read as a number", () => {
    expect(historySearchSchema.parse({ type: 7 })).toEqual({ type: "7" });
  });

  test("reads the deletion flag as the number the address carries", () => {
    expect(historySearchSchema.parse({ deleted: 1 })).toEqual({ deleted: 1 });
    expect(historySearchSchema.parse({ deleted: "1" })).toEqual({
      deleted: 1,
    });
    expect(historySearchSchema.parse({ deleted: "yes" })).toEqual({});
  });

  test("reads the Opening correction flag the same way", () => {
    expect(historySearchSchema.parse({ corrected: "1" })).toEqual({
      corrected: 1,
    });
    expect(historySearchSchema.parse({ corrected: "yes" })).toEqual({});
  });

  test("drops a repeated page or saved id rather than reading it", () => {
    expect(
      historySearchSchema.parse({ page: ["2", "3"], created: ["c", "d"] }),
    ).toEqual({});
  });

  test("reads one tag or several from the address as a list", () => {
    expect(historySearchSchema.parse({ tagId: COFFEE }).tagId).toEqual([
      COFFEE,
    ]);
    expect(
      historySearchSchema.parse({ tagId: [COFFEE, "", SNACKS] }).tagId,
    ).toEqual([COFFEE, SNACKS]);
    expect(historySearchSchema.parse({ tagId: [] }).tagId).toBeUndefined();
  });

  test("reads the page, rows per page, sort and order the address names", () => {
    expect(
      historySearchSchema.parse({
        page: 3,
        pageSize: 25,
        sort: "amount",
        order: "asc",
      }),
    ).toEqual({ page: 3, pageSize: 25, sort: "amount", order: "asc" });
    expect(historySearchSchema.parse({ page: "2", pageSize: "100" })).toEqual({
      page: 2,
      pageSize: 100,
    });
  });

  test("drops a page, size, sort or order the table cannot show", () => {
    expect(
      historySearchSchema.parse({
        page: 0,
        pageSize: 20,
        sort: "category",
        order: "up",
      }),
    ).toEqual({});
    expect(historySearchSchema.parse({ page: 1.5 })).toEqual({});
    expect(historySearchSchema.parse({ page: "1e21" })).toEqual({});
    expect(historySearchSchema.parse({ page: [2, 3] })).toEqual({});
  });
});
