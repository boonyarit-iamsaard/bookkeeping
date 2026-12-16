import type {
  CategoryKind,
  CategorySummary,
} from "@bookkeeping/domain/categories";
import { CATEGORY_KINDS } from "@bookkeeping/domain/categories";
import { z } from "zod";
import { CATEGORY_KIND_LABELS } from "@/features/categories/category-labels";
import { foldCategoryName } from "@/features/categories/category-search";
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

/** A category with its Entries: a child's own, a parent's including its children's. */
export interface CategoryEntriesRow {
  category: CategorySummary;
  entries: number;
}

/** A parent with its shown children. */
export interface CategoryFamily extends CategoryEntriesRow {
  children: readonly CategoryEntriesRow[];
}

/** One kind's families, with how many categories they show. */
export interface CategorySection {
  kind: CategoryKind;
  count: number;
  families: readonly CategoryFamily[];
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

/** The columns the desktop table sorts by; sorting applies within each level. */
export const CATEGORY_SORT_IDS = ["name", "entries"] as const;
export type CategorySortId = (typeof CATEGORY_SORT_IDS)[number];

export interface CategorySort {
  id: CategorySortId;
  desc: boolean;
}

interface BuildCategorySectionsOptions {
  categories: readonly CategorySummary[];
  usage: Readonly<Record<string, number>>;
  view: Readonly<CategoriesView>;
  /** Client-side name search; absent or blank keeps all names. */
  query?: string;
  /** Absent keeps the default order. */
  sort?: Readonly<CategorySort>;
}

function compareRows(
  sort: Readonly<CategorySort> | undefined,
): (left: CategoryEntriesRow, right: CategoryEntriesRow) => number {
  return (left, right) => {
    if (!sort) {
      return compareCategories(left.category, right.category);
    }
    const order =
      sort.id === "name"
        ? left.category.name.localeCompare(right.category.name, undefined, {
            sensitivity: "base",
          })
        : left.entries - right.entries;
    return (
      (sort.desc ? -order : order) ||
      compareCategories(left.category, right.category)
    );
  };
}

/**
 * The desktop table's tree: an Expense section then an Income section, each of
 * parent families (alphabetical, Uncategorized last) with their children
 * nested, and a tree-aware Usage filter that keeps a parent when it or any
 * child matches.
 */
export function buildCategorySections({
  categories,
  usage,
  view,
  query,
  sort,
}: Readonly<BuildCategorySectionsOptions>): CategorySection[] {
  if (view.state === "invalid") {
    return [];
  }
  const { kind, usage: usageFilter } = view.filters;
  const needle = foldCategoryName(query ?? "");
  const kinds = kind ? [kind] : CATEGORY_KIND_FILTERS;
  function entriesOf(category: Readonly<CategorySummary>) {
    return usage[category.id] ?? 0;
  }
  function matches(category: Readonly<CategorySummary>) {
    return (
      matchesUsage({
        categoryId: category.id,
        usage,
        filter: usageFilter,
      }) &&
      (needle.length === 0 || foldCategoryName(category.name).includes(needle))
    );
  }
  const compare = compareRows(sort);

  return kinds.flatMap((activeKind): CategorySection[] => {
    const tree = categories.filter((category) => category.kind === activeKind);
    const families = tree
      .filter((category) => category.parentId === null)
      .flatMap((parent): CategoryFamily[] => {
        const allChildren = tree.filter(
          (category) => category.parentId === parent.id,
        );
        const children = allChildren
          .filter(matches)
          .map((category) => ({ category, entries: entriesOf(category) }))
          .toSorted(compare);
        if (!matches(parent) && children.length === 0) {
          return [];
        }
        const entries = allChildren.reduce(
          (total, child) => total + entriesOf(child),
          entriesOf(parent),
        );
        return [{ category: parent, entries, children }];
      })
      .toSorted(compare);
    const count = families.reduce(
      (total, family) => total + 1 + family.children.length,
      0,
    );
    return count === 0 ? [] : [{ kind: activeKind, count, families }];
  });
}
