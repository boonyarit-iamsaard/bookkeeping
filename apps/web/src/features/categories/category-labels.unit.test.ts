import { describe, expect, test } from "vitest";
import {
  categoryCountLabel,
  categoryRowCountLabel,
} from "@/features/categories/category-labels";

describe("categoryCountLabel", () => {
  test("counts in words with irregular plural", () => {
    expect(categoryCountLabel(1)).toBe("1 category");
    expect(categoryCountLabel(3)).toBe("3 categories");
  });
});

describe("categoryRowCountLabel", () => {
  test("shows matching count of total when filtered", () => {
    expect(
      categoryRowCountLabel({
        filtered: true,
        displayedCount: 2,
        totalCount: 46,
      }),
    ).toBe("2 of 46 categories");
  });

  test("shows total count when unfiltered", () => {
    expect(
      categoryRowCountLabel({
        filtered: false,
        displayedCount: 46,
        totalCount: 46,
      }),
    ).toBe("46 categories");
  });
});
