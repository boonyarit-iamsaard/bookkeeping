import type { CategorySummary } from "@bookkeeping/domain/categories";
import { CATEGORY_KINDS } from "@bookkeeping/domain/categories";
import { z } from "zod";
import { CATEGORY_KIND_LABELS } from "@/features/categories/category-labels";
import { searchValue } from "@/shared/helpers/search-value";

export const CATEGORY_KIND_FILTERS = ["expense", "income"] as const;

export const CATEGORY_USAGE_FILTERS = ["used", "unused"] as const;
export type CategoryUsageFilter = (typeof CATEGORY_USAGE_FILTERS)[number];

export const CATEGORY_USAGE_LABELS: Record<CategoryUsageFilter, string> = {
  used: "Used",
  unused: "Unused",
};

export const CATEGORY_FILTER_KEYS = ["kind", "usage"] as const;
export type CategoryFilterKey = (typeof CATEGORY_FILTER_KEYS)[number];

export type CategoryFilterValues = Partial<Record<CategoryFilterKey, string>>;

/**
 * The categories address as the URL carries it: raw filter strings so invalid
 * parameters stay visible for error recovery.
 */
export const categoriesSearchSchema = z.object({
  kind: searchValue,
  usage: searchValue,
});

export type CategoriesSearch = z.infer<typeof categoriesSearchSchema>;

const categoryFiltersSchema = z.object({
  kind: z.enum(CATEGORY_KINDS).optional(),
  usage: z.enum(CATEGORY_USAGE_FILTERS).optional(),
});

export type CategoryFilters = z.infer<typeof categoryFiltersSchema>;

interface CategoriesViewBase {
  values: CategoryFilterValues;
  hasFilters: boolean;
}

interface ValidCategoriesView extends CategoriesViewBase {
  state: "valid";
  filters: CategoryFilters;
}

interface InvalidCategoriesView extends CategoriesViewBase {
  state: "invalid";
  errors: readonly string[];
  invalidKeys: ReadonlySet<CategoryFilterKey>;
}

export type CategoriesView = ValidCategoriesView | InvalidCategoriesView;

const FILTER_ERROR_MESSAGES: Record<CategoryFilterKey, string> = {
  kind: "Choose a valid kind.",
  usage: "Choose a valid usage.",
};

const FILTER_FIELD_LABELS: Record<CategoryFilterKey, string> = {
  kind: "Kind",
  usage: "Usage",
};

export type CategoryFilterField =
  (typeof FILTER_FIELD_LABELS)[CategoryFilterKey];

export interface CategoryFilterChip {
  key: CategoryFilterKey;
  field: CategoryFilterField;
  value: string;
  invalid: boolean;
  without: CategoryFilterValues;
}

export interface FilteredCategoryGroup {
  parent: CategorySummary;
  children: readonly CategorySummary[];
  /** Total children belonging to this parent before usage filtering. */
  totalChildCount: number;
}

function filterValues(
  search: Readonly<CategoriesSearch>,
): CategoryFilterValues {
  return Object.fromEntries(
    CATEGORY_FILTER_KEYS.flatMap((key) =>
      search[key] === undefined ? [] : [[key, search[key]]],
    ),
  );
}

const FILTER_VALUE_LABELS: Record<
  CategoryFilterKey,
  Readonly<Record<string, string>>
> = {
  kind: CATEGORY_KIND_LABELS,
  usage: CATEGORY_USAGE_LABELS,
};

function labelForValue(key: CategoryFilterKey, raw: string): string {
  return FILTER_VALUE_LABELS[key][raw] ?? raw;
}

function compareCategories(
  left: Readonly<CategorySummary>,
  right: Readonly<CategorySummary>,
): number {
  if (left.isProtected !== right.isProtected) {
    return left.isProtected ? 1 : -1;
  }
  return left.name.localeCompare(right.name, undefined, {
    sensitivity: "base",
  });
}

function matchesUsage({
  categoryId,
  usage,
  filter,
}: Readonly<{
  categoryId: string;
  usage: Readonly<Record<string, number>>;
  filter: CategoryUsageFilter | undefined;
}>): boolean {
  if (!filter) {
    return true;
  }
  const count = usage[categoryId] ?? 0;
  return filter === "used" ? count > 0 : count === 0;
}

/** Parses the categories URL parameters into validated filter rules or field errors. */
export function buildCategoriesView(
  search: Readonly<CategoriesSearch>,
): CategoriesView {
  const values = filterValues(search);
  const hasFilters = Object.keys(values).length > 0;
  const result = categoryFiltersSchema.safeParse(values);
  if (result.success) {
    return {
      state: "valid",
      values,
      hasFilters,
      filters: result.data,
    };
  }
  const errors = new Set<string>();
  const invalidKeys = new Set<CategoryFilterKey>();
  for (const issue of result.error.issues) {
    const field = CATEGORY_FILTER_KEYS.find((key) => key === issue.path[0]);
    if (field) {
      errors.add(FILTER_ERROR_MESSAGES[field]);
      invalidKeys.add(field);
    }
  }
  return {
    state: "invalid",
    values,
    hasFilters,
    errors: [...errors],
    invalidKeys,
  };
}

/** Returns filter values with one control updated; an empty value removes that filter. */
export function changeCategoryFilter(
  values: Readonly<CategoryFilterValues>,
  { key, value }: Readonly<{ key: CategoryFilterKey; value: string }>,
): CategoryFilterValues {
  const { [key]: _previous, ...rest } = values;
  return value === "" ? rest : { ...rest, [key]: value };
}

/** Builds ordered removable chips for all active (and invalid) category filters. */
export function categoryFilterChips(
  view: Readonly<CategoriesView>,
): CategoryFilterChip[] {
  const invalidKeys: ReadonlySet<CategoryFilterKey> =
    view.state === "invalid" ? view.invalidKeys : new Set();
  return CATEGORY_FILTER_KEYS.flatMap((key) => {
    const raw = view.values[key];
    if (!raw) {
      return [];
    }
    const { [key]: _removed, ...without } = view.values;
    return [
      {
        key,
        field: FILTER_FIELD_LABELS[key],
        value: labelForValue(key, raw),
        invalid: invalidKeys.has(key),
        without,
      },
    ];
  });
}

interface FilterCategoriesOptions {
  categories: readonly CategorySummary[];
  usage: Readonly<Record<string, number>>;
  view: Readonly<CategoriesView>;
}

/**
 * Groups, filters, and orders categories for the desktop table: Expense parent
 * groups then Income parent groups (alphabetical, Uncategorized last), with
 * tree-aware Usage filtering that retains a parent when it or any child matches.
 */
export function filterCategories({
  categories,
  usage,
  view,
}: Readonly<FilterCategoriesOptions>): FilteredCategoryGroup[] {
  if (view.state === "invalid") {
    return [];
  }
  const { kind, usage: usageFilter } = view.filters;
  const kinds = kind ? [kind] : CATEGORY_KIND_FILTERS;
  const groups: FilteredCategoryGroup[] = [];

  for (const activeKind of kinds) {
    const tree = categories.filter((category) => category.kind === activeKind);
    const parents = tree
      .filter((category) => category.parentId === null)
      .toSorted(compareCategories);

    for (const parent of parents) {
      const allChildren = tree
        .filter((category) => category.parentId === parent.id)
        .toSorted(compareCategories);
      const matchingChildren = allChildren.filter((child) =>
        matchesUsage({ categoryId: child.id, usage, filter: usageFilter }),
      );
      const parentMatches = matchesUsage({
        categoryId: parent.id,
        usage,
        filter: usageFilter,
      });
      if (parentMatches || matchingChildren.length > 0) {
        groups.push({
          parent,
          children: matchingChildren,
          totalChildCount: allChildren.length,
        });
      }
    }
  }

  return groups;
}

/** Counts every displayed parent and child category across filtered groups. */
export function countDisplayedCategories(
  groups: readonly FilteredCategoryGroup[],
): number {
  return groups.reduce((total, group) => total + 1 + group.children.length, 0);
}
