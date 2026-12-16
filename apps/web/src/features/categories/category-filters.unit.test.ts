import type { CategorySummary } from "@bookkeeping/domain/categories";
import { describe, expect, test } from "vitest";
import {
  buildCategoriesView,
  buildCategorySections,
  categoriesSearchSchema,
  categoryFilterChips,
  changeCategoryFilter,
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

describe("buildCategorySections", () => {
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
    "exp-food": 2,
    "exp-groceries": 3,
    "exp-uncat": 5,
    "inc-salary": 1,
  };

  /** "kind · count" → each family as "id entries", with its children's under it. */
  function outline(
    sections: ReturnType<typeof buildCategorySections>,
  ): Record<string, unknown> {
    return Object.fromEntries(
      sections.map((section) => [
        `${section.kind} · ${section.count}`,
        section.families.map((family) => {
          const label = `${family.category.id} ${family.entries}`;
          return family.children.length === 0
            ? label
            : {
                [label]: family.children.map(
                  (child) => `${child.category.id} ${child.entries}`,
                ),
              };
        }),
      ]),
    );
  }

  test("is empty when the view is invalid", () => {
    expect(
      buildCategorySections({
        categories,
        usage,
        view: buildCategoriesView({ kind: "bogus" }),
      }),
    ).toEqual([]);
  });

  test("leads with Expense then Income, alphabetical with Uncategorized last, a parent counting its family's entries", () => {
    expect(
      outline(
        buildCategorySections({
          categories,
          usage,
          view: buildCategoriesView({}),
        }),
      ),
    ).toEqual({
      "expense · 5": [
        { "exp-food 5": ["exp-groceries 3", "exp-restaurants 0"] },
        "exp-transport 0",
        "exp-uncat 5",
      ],
      "income · 3": ["inc-bonus 0", "inc-salary 1", "inc-uncat 0"],
    });
  });

  test("the Kind filter keeps only that section", () => {
    expect(
      outline(
        buildCategorySections({
          categories,
          usage,
          view: buildCategoriesView({ kind: "income" }),
        }),
      ),
    ).toEqual({
      "income · 3": ["inc-bonus 0", "inc-salary 1", "inc-uncat 0"],
    });
  });

  test("Usage keeps a parent when it or a child matches, shows only matching children, and keeps the family total", () => {
    expect(
      outline(
        buildCategorySections({
          categories,
          usage,
          view: buildCategoriesView({ usage: "unused" }),
        }),
      ),
    ).toEqual({
      "expense · 3": [
        { "exp-food 5": ["exp-restaurants 0"] },
        "exp-transport 0",
      ],
      "income · 2": ["inc-bonus 0", "inc-uncat 0"],
    });
  });

  test("drops a section with no match", () => {
    expect(
      outline(
        buildCategorySections({
          categories,
          usage,
          view: buildCategoriesView({ kind: "expense", usage: "used" }),
        }),
      ),
    ).toEqual({
      "expense · 3": [{ "exp-food 5": ["exp-groceries 3"] }, "exp-uncat 5"],
    });
    expect(
      buildCategorySections({
        categories: categories.filter(
          (category) => category.kind === "expense",
        ),
        usage,
        view: buildCategoriesView({}),
      }).map((section) => section.kind),
    ).toEqual(["expense"]);
  });

  test("sorts by name within each level and keeps sections in place", () => {
    expect(
      outline(
        buildCategorySections({
          categories,
          usage,
          view: buildCategoriesView({}),
          sort: { id: "name", desc: true },
        }),
      ),
    ).toEqual({
      "expense · 5": [
        "exp-uncat 5",
        "exp-transport 0",
        { "exp-food 5": ["exp-restaurants 0", "exp-groceries 3"] },
      ],
      "income · 3": ["inc-uncat 0", "inc-salary 1", "inc-bonus 0"],
    });
  });

  test("sorts by Entries within each level, ties in default order", () => {
    expect(
      outline(
        buildCategorySections({
          categories,
          usage,
          view: buildCategoriesView({}),
          sort: { id: "entries", desc: true },
        }),
      ),
    ).toEqual({
      "expense · 5": [
        { "exp-food 5": ["exp-groceries 3", "exp-restaurants 0"] },
        "exp-uncat 5",
        "exp-transport 0",
      ],
      "income · 3": ["inc-salary 1", "inc-bonus 0", "inc-uncat 0"],
    });
    expect(
      outline(
        buildCategorySections({
          categories,
          usage,
          view: buildCategoriesView({ kind: "income" }),
          sort: { id: "entries", desc: false },
        }),
      ),
    ).toEqual({
      "income · 3": ["inc-bonus 0", "inc-uncat 0", "inc-salary 1"],
    });
  });

  test("filters case- and accent-insensitively by query and treats whitespace as unfiltered", () => {
    const withCafe: readonly CategorySummary[] = [
      ...categories,
      makeCategory({
        id: "exp-cafe",
        kind: "expense",
        parentId: "exp-food",
        name: "Café",
      }),
    ];
    expect(
      outline(
        buildCategorySections({
          categories: withCafe,
          usage,
          view: buildCategoriesView({}),
          query: "   ",
        }),
      ),
    ).toEqual({
      "expense · 6": [
        {
          "exp-food 5": ["exp-cafe 0", "exp-groceries 3", "exp-restaurants 0"],
        },
        "exp-transport 0",
        "exp-uncat 5",
      ],
      "income · 3": ["inc-bonus 0", "inc-salary 1", "inc-uncat 0"],
    });
    expect(
      outline(
        buildCategorySections({
          categories: withCafe,
          usage,
          view: buildCategoriesView({}),
          query: "CAFE",
        }),
      ),
    ).toEqual({
      "expense · 2": [{ "exp-food 5": ["exp-cafe 0"] }],
    });
  });

  test("query retains matching child's parent with full family entries, keeps matching parent without non-matching children, and combines with Kind/Usage", () => {
    expect(
      outline(
        buildCategorySections({
          categories,
          usage,
          view: buildCategoriesView({}),
          query: "GROC",
        }),
      ),
    ).toEqual({
      "expense · 2": [{ "exp-food 5": ["exp-groceries 3"] }],
    });

    expect(
      outline(
        buildCategorySections({
          categories,
          usage,
          view: buildCategoriesView({}),
          query: "Food",
        }),
      ),
    ).toEqual({
      "expense · 1": ["exp-food 5"],
    });

    expect(
      outline(
        buildCategorySections({
          categories,
          usage,
          view: buildCategoriesView({}),
          query: "uncat",
        }),
      ),
    ).toEqual({
      "expense · 1": ["exp-uncat 5"],
      "income · 1": ["inc-uncat 0"],
    });

    expect(
      outline(
        buildCategorySections({
          categories,
          usage,
          view: buildCategoriesView({ kind: "expense", usage: "used" }),
          query: "groc",
        }),
      ),
    ).toEqual({
      "expense · 2": [{ "exp-food 5": ["exp-groceries 3"] }],
    });

    expect(
      buildCategorySections({
        categories,
        usage,
        view: buildCategoriesView({ kind: "income" }),
        query: "groc",
      }),
    ).toEqual([]);
  });
});
