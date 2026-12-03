import { describe, expect, test } from "vitest";
import { historySearchSchema } from "./history-schema";
import {
  buildHistoryView,
  buildWalletHistoryView,
  historyReadSearch,
  walletHistoryReadSearch,
} from "./history-view";

const CASH = "00000000-0000-4000-8000-000000000001";
const COFFEE = "00000000-0000-4000-8000-000000000003";

describe("history view", () => {
  test("valid filters read the page the address names", () => {
    expect(
      buildHistoryView({
        from: "2026-09-01",
        to: "2026-09-30",
        walletId: CASH,
        type: "expense",
        tagId: [COFFEE],
      }),
    ).toEqual({
      state: "valid",
      values: {
        from: "2026-09-01",
        to: "2026-09-30",
        walletId: CASH,
        type: "expense",
        tagId: [COFFEE],
      },
      hasFilters: true,
      list: {
        from: "2026-09-01",
        to: "2026-09-30",
        walletId: CASH,
        type: "expense",
        tagId: [COFFEE],
        page: "1",
        pageSize: "50",
        sort: "date",
        order: "desc",
      },
    });
  });

  test("the numbered page keeps the address's page, size, sort and order", () => {
    const view = buildHistoryView({
      type: "income",
      page: 3,
      pageSize: 10,
      sort: "amount",
      order: "asc",
    });
    expect(view).toMatchObject({
      state: "valid",
      values: { type: "income" },
      list: {
        type: "income",
        page: "3",
        pageSize: "10",
        sort: "amount",
        order: "asc",
      },
    });
  });

  test("invalid filters read nothing and name each malformed field", () => {
    const view = buildHistoryView({
      from: "bogus",
      walletId: "gone",
      type: "7",
      categoryId: "not-a-uuid",
      page: 2,
    });
    expect(view).not.toHaveProperty("list");
    expect(view).toMatchObject({
      state: "invalid",
      values: {
        from: "bogus",
        walletId: "gone",
        type: "7",
        categoryId: "not-a-uuid",
      },
      hasFilters: true,
      errors: [
        "Choose a valid From date.",
        "Choose a valid wallet.",
        "Choose a valid category.",
        "Choose a valid type.",
      ],
    });
    expect(view.state === "invalid" && [...view.invalidKeys]).toEqual([
      "from",
      "walletId",
      "categoryId",
      "type",
    ]);
  });

  test("a reversed date range names the order but marks neither date", () => {
    const view = buildHistoryView({ from: "2026-09-03", to: "2026-09-01" });
    expect(view).toMatchObject({
      state: "invalid",
      errors: ["From date must be on or before To date."],
    });
    expect(view.state === "invalid" && view.invalidKeys.size).toBe(0);
  });

  test("marks only the chosen tag the history does not accept", () => {
    const view = buildHistoryView({ tagId: [COFFEE, "gone"] });
    expect(view).toMatchObject({
      state: "invalid",
      errors: ["Choose tags from the list."],
    });
    expect(view.state === "invalid" && [...view.invalidKeys]).toEqual([
      "tagId:gone",
    ]);
  });

  test("a repeated single-choice parameter is an invalid filter", () => {
    const view = buildHistoryView(
      historySearchSchema.parse({ from: ["2026-09-01", "2026-09-02"] }),
    );
    expect(view).toMatchObject({ state: "invalid", hasFilters: true });
    expect(view.state === "invalid" && [...view.invalidKeys]).toEqual(["from"]);
  });

  test("the page, sort, saved id, and deletion flag are not filters", () => {
    expect(
      buildHistoryView({
        page: 2,
        sort: "amount",
        created: CASH,
        deleted: 1,
      }),
    ).toEqual({
      state: "valid",
      values: {},
      hasFilters: false,
      list: { page: "2", pageSize: "50", sort: "amount", order: "desc" },
    });
  });
});

describe("the phone and desktop reads of one address", () => {
  const address = {
    type: "expense",
    page: 2,
    pageSize: 10,
    sort: "amount",
    order: "asc",
  } as const;

  test("the desktop keeps the table's size, sort and order", () => {
    expect(historyReadSearch(address, { desktop: true })).toEqual(address);
  });

  test("the desktop reads 10 rows when the address names no size", () => {
    const read = historyReadSearch({ type: "expense" }, { desktop: true });
    expect(read).toEqual({ type: "expense", pageSize: 10 });
    expect(buildHistoryView(read)).toMatchObject({
      list: { pageSize: "10" },
    });
    expect(buildWalletHistoryView(CASH, read)).toMatchObject({
      state: "valid",
      list: { walletId: CASH, pageSize: "10" },
    });
  });

  test("the desktop reads the size the address names over its default", () => {
    const read = historyReadSearch({ pageSize: 50 }, { desktop: true });
    expect(buildHistoryView(read)).toMatchObject({
      list: { pageSize: "50" },
    });
  });

  test("the phone reads the server's default size whatever the address names", () => {
    const read = historyReadSearch(address, { desktop: false });
    expect(buildHistoryView(read)).toMatchObject({
      list: { pageSize: "50" },
    });
    expect(
      buildHistoryView(historyReadSearch({}, { desktop: false })),
    ).toMatchObject({ list: { pageSize: "50" } });
  });

  test("the phone keeps the filters and page, and drops the table's size, sort and order", () => {
    expect(historyReadSearch(address, { desktop: false })).toEqual({
      type: "expense",
      page: 2,
    });
  });

  test("a wallet's desktop read keeps filters and defaults to 10 rows", () => {
    const read = walletHistoryReadSearch(
      { from: "2026-09-01", type: "expense", tagId: [COFFEE] },
      { desktop: true },
    );
    expect(read).toEqual({
      from: "2026-09-01",
      type: "expense",
      tagId: [COFFEE],
      pageSize: 10,
    });
    expect(buildWalletHistoryView(CASH, read)).toEqual({
      state: "valid",
      hasFilters: true,
      values: {
        from: "2026-09-01",
        type: "expense",
        tagId: [COFFEE],
      },
      list: {
        walletId: CASH,
        from: "2026-09-01",
        type: "expense",
        tagId: [COFFEE],
        page: "1",
        pageSize: "10",
        sort: "date",
        order: "desc",
      },
    });
  });

  test("a wallet's phone read strips desktop filters and table settings, keeping page and notices", () => {
    const read = walletHistoryReadSearch(
      {
        from: "bogus",
        to: "2026-09-30",
        type: "expense",
        categoryId: COFFEE,
        tagId: [COFFEE],
        page: 2,
        pageSize: 10,
        sort: "amount",
        order: "asc",
        created: CASH,
        deleted: 1,
      },
      { desktop: false },
    );
    expect(read).toEqual({ page: 2, created: CASH, deleted: 1 });
    expect(buildWalletHistoryView(CASH, read)).toEqual({
      state: "valid",
      hasFilters: false,
      values: {},
      list: {
        walletId: CASH,
        page: "2",
        pageSize: "50",
        sort: "date",
        order: "desc",
      },
    });
  });

  test("a wallet's invalid filters skip the list and report field errors", () => {
    const view = buildWalletHistoryView(CASH, {
      from: "2026-09-05",
      to: "2026-09-01",
      tagId: [COFFEE, "bad-tag"],
    });
    expect(view).not.toHaveProperty("list");
    expect(view).toMatchObject({
      state: "invalid",
      hasFilters: true,
      errors: [
        "Choose tags from the list.",
        "From date must be on or before To date.",
      ],
    });
    expect(view.state === "invalid" && [...view.invalidKeys]).toEqual([
      "tagId:bad-tag",
    ]);
  });
});
