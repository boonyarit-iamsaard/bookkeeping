import type { CategorySummary } from "@bookkeeping/domain/categories";
import { describe, expect, test } from "vitest";
import {
  buildCategoriesView,
  categoriesSearchSchema,
  categoryFilterChips,
  changeCategoryFilter,
  countDisplayedCategories,
  filterCategories,
} from "./category-filters";

function makeCategory(
  overrides: Readonly<Partial<CategorySummary>> &
    Pick<CategorySummary, "id" | "name">,
): CategorySummary {
  return {
    kind: "expense",
    parentId: null,
    iconId: "generic",
    isProtected: false,
    ...overrides,
  };
}

describe("categories search schema", () => {
  test("keeps text filter values and drops empty or unrelated params", () => {
    expect(
      categoriesSearchSchema.parse({
        kind: "expense",
        usage: "",
        unrelated: "x",
      }),
    ).toEqual({
      kind: "expense",
    });
  });

  test("preserves numeric-like invalid strings and marks repeated params invalid", () => {
    expect(categoriesSearchSchema.parse({ kind: 7 })).toEqual({ kind: "7" });
    expect(
      categoriesSearchSchema.parse({
        kind: ["expense", "income"],
        usage: ["used", "unused"],
      }),
    ).toEqual({ kind: "invalid", usage: "invalid" });
  });
});

describe("buildCategoriesView", () => {
  test("treats empty search as valid with no filters", () => {
    expect(buildCategoriesView({})).toEqual({
      state: "valid",
      values: {},
      hasFilters: false,
      filters: {},
    });
  });

  test("accepts valid kind and usage filters", () => {
    expect(
      buildCategoriesView({
        kind: "income",
        usage: "used",
      }),
    ).toEqual({
      state: "valid",
      values: {
        kind: "income",
        usage: "used",
      },
      hasFilters: true,
      filters: {
        kind: "income",
        usage: "used",
      },
    });
  });

  test("reports invalid filter fields and keeps raw values", () => {
    const view = buildCategoriesView({
      kind: "bogus",
      usage: "unknown",
    });
    expect(view).toMatchObject({
      state: "invalid",
      values: { kind: "bogus", usage: "unknown" },
      hasFilters: true,
      errors: ["Choose a valid kind.", "Choose a valid usage."],
    });
    expect(view.state === "invalid" && [...view.invalidKeys]).toEqual([
      "kind",
      "usage",
    ]);
  });
});

describe("changeCategoryFilter", () => {
  test("replaces a filter value and removes it when empty", () => {
    const start = { kind: "expense" };
    expect(
      changeCategoryFilter(start, { key: "usage", value: "unused" }),
    ).toEqual({
      kind: "expense",
      usage: "unused",
    });
    expect(changeCategoryFilter(start, { key: "kind", value: "" })).toEqual({});
  });
});

describe("categoryFilterChips", () => {
  test("produces ordered chips with labels, invalid markers, and without payloads", () => {
    const chips = categoryFilterChips(
      buildCategoriesView({
        usage: "unused",
        kind: "bogus",
      }),
    );
    expect(chips).toEqual([
      {
        key: "kind",
        field: "Kind",
        value: "bogus",
        invalid: true,
        without: { usage: "unused" },
      },
      {
        key: "usage",
        field: "Usage",
        value: "Unused",
        invalid: false,
        without: { kind: "bogus" },
      },
    ]);
  });
});

describe("filterCategories", () => {
  const categories: readonly CategorySummary[] = [
    makeCategory({
      id: "exp-uncat",
      kind: "expense",
      name: "Uncategorized",
      isProtected: true,
    }),
    makeCategory({
      id: "inc-uncat",
      kind: "income",
      name: "Uncategorized",
      isProtected: true,
    }),
    makeCategory({ id: "exp-transport", kind: "expense", name: "Transport" }),
    makeCategory({
      id: "exp-food",
      kind: "expense",
      name: "Food & Drink",
    }),
    makeCategory({
      id: "exp-restaurants",
      kind: "expense",
      parentId: "exp-food",
      name: "Restaurants",
    }),
    makeCategory({
      id: "exp-groceries",
      kind: "expense",
      parentId: "exp-food",
      name: "Groceries",
    }),
    makeCategory({ id: "inc-salary", kind: "income", name: "Salary" }),
    makeCategory({ id: "inc-bonus", kind: "income", name: "Bonus" }),
  ];

  const usage: Readonly<Record<string, number>> = {
    "exp-groceries": 3,
    "inc-salary": 1,
  };

  test("returns empty list when view is invalid", () => {
    expect(
      filterCategories({
        categories,
        usage,
        view: buildCategoriesView({ kind: "bogus" }),
      }),
    ).toEqual([]);
  });

  test("orders Expense parent groups first then Income, alphabetical with Uncategorized last", () => {
    const groups = filterCategories({
      categories,
      usage,
      view: buildCategoriesView({}),
    });
    expect(groups.map((group) => group.parent.id)).toEqual([
      "exp-food",
      "exp-transport",
      "exp-uncat",
      "inc-bonus",
      "inc-salary",
      "inc-uncat",
    ]);
    expect(groups[0]?.children.map((child) => child.id)).toEqual([
      "exp-groceries",
      "exp-restaurants",
    ]);
    expect(groups[0]?.totalChildCount).toBe(2);
  });

  test("filters by kind", () => {
    const groups = filterCategories({
      categories,
      usage,
      view: buildCategoriesView({ kind: "income" }),
    });
    expect(groups.map((group) => group.parent.id)).toEqual([
      "inc-bonus",
      "inc-salary",
      "inc-uncat",
    ]);
  });

  test("usage=used keeps parent when parent or any child is used and shows only used children", () => {
    const groups = filterCategories({
      categories,
      usage,
      view: buildCategoriesView({ usage: "used" }),
    });
    expect(groups).toEqual([
      {
        parent: expect.objectContaining({ id: "exp-food" }),
        children: [expect.objectContaining({ id: "exp-groceries" })],
        totalChildCount: 2,
      },
      {
        parent: expect.objectContaining({ id: "inc-salary" }),
        children: [],
        totalChildCount: 0,
      },
    ]);
  });

  test("usage=unused keeps parent when parent or any child is unused and shows only unused children", () => {
    const groups = filterCategories({
      categories,
      usage,
      view: buildCategoriesView({ usage: "unused" }),
    });
    expect(groups.map((group) => group.parent.id)).toEqual([
      "exp-food",
      "exp-transport",
      "exp-uncat",
      "inc-bonus",
      "inc-uncat",
    ]);
    expect(groups[0]?.children.map((child) => child.id)).toEqual([
      "exp-restaurants",
    ]);
    expect(groups[0]?.totalChildCount).toBe(2);
  });

  test("combines kind and usage filters", () => {
    const groups = filterCategories({
      categories,
      usage,
      view: buildCategoriesView({ kind: "expense", usage: "used" }),
    });
    expect(groups.map((group) => group.parent.id)).toEqual(["exp-food"]);
    expect(groups[0]?.children.map((child) => child.id)).toEqual([
      "exp-groceries",
    ]);
  });
});

describe("countDisplayedCategories", () => {
  test("counts parents and displayed children", () => {
    const groups = filterCategories({
      categories: [
        makeCategory({ id: "p1", name: "Food" }),
        makeCategory({ id: "c1", parentId: "p1", name: "Groceries" }),
        makeCategory({ id: "c2", parentId: "p1", name: "Restaurants" }),
      ],
      usage: { c1: 1 },
      view: buildCategoriesView({ usage: "used" }),
    });
    expect(countDisplayedCategories(groups)).toBe(2);
  });
});
