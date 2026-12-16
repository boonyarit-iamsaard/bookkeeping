import type { CategorySummary } from "@bookkeeping/domain/categories";
import { Link, useNavigate } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Page } from "@/core/shell/page";
import { TitleBar } from "@/core/shell/title-bar";
import { createCategoryColors } from "@/features/categories/category-color";
import type {
  CategoriesSearch,
  CategoryFilterValues,
} from "@/features/categories/category-filters";
import { buildCategoriesView } from "@/features/categories/category-filters";
import { foldCategoryName } from "@/features/categories/category-search";
import { CategoryDataTable } from "@/features/categories/components/category-data-table";
import { CategoryFilterPopover } from "@/features/categories/components/category-filter-popover";
import { CategoryToolbarChips } from "@/features/categories/components/category-toolbar-chips";
import { TableCard } from "@/shared/components/dashboard-card";
import { ErrorNotice } from "@/shared/components/error-notice";
import { TableCardSkeleton } from "@/shared/components/skeleton";
import { Button, buttonVariants } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";

interface CategoriesDesktopProps {
  categories: readonly CategorySummary[];
  /** Current entry counts by category id; absent means none. */
  usage: Readonly<Record<string, number>>;
  search: CategoriesSearch;
}

function ClearFiltersLink() {
  return (
    <Link
      to="/categories"
      search={{}}
      className={buttonVariants({ variant: "secondary", size: "lg" })}
    >
      Clear filters
    </Link>
  );
}

function InvalidCategoriesFilter({
  errors,
}: Readonly<{ errors: readonly string[] }>) {
  return (
    <div className="flex flex-col items-start gap-4">
      <ErrorNotice>
        {errors.map((error) => (
          <p key={error}>{error}</p>
        ))}
      </ErrorNotice>
      <ClearFiltersLink />
    </div>
  );
}

interface NoMatchingCategoriesProps {
  hasQuery: boolean;
  hasFilters: boolean;
  onClearSearch: () => void;
  onClearAll: () => void;
}

function NoMatchingCategories({
  hasQuery,
  hasFilters,
  onClearSearch,
  onClearAll,
}: Readonly<NoMatchingCategoriesProps>) {
  let message =
    "Try different filter choices, or clear the filters to see all your categories.";
  let action = <ClearFiltersLink />;

  if (hasQuery && !hasFilters) {
    message =
      "No category name contains that text. Clear the search to see all your categories.";
    action = (
      <Button variant="secondary" size="lg" onClick={onClearSearch}>
        Clear search
      </Button>
    );
  } else if (hasQuery && hasFilters) {
    message =
      "Try a different search or filter choice, or clear them to see all your categories.";
    action = (
      <Button variant="secondary" size="lg" onClick={onClearAll}>
        Clear filters
      </Button>
    );
  }

  return (
    <section
      aria-labelledby="no-matching-categories-heading"
      className="flex flex-col items-start gap-4"
    >
      <div className="flex flex-col gap-1.5">
        <h2
          id="no-matching-categories-heading"
          className="text-lg font-bold tracking-tight"
        >
          No matching categories
        </h2>
        <p className="text-muted-foreground max-w-prose text-sm leading-normal">
          {message}
        </p>
      </div>
      {action}
    </section>
  );
}

/** Unified full-width TableCard with URL-backed filters, client-side search, column visibility, and the whole category tree in sections. */
export function CategoriesDesktop({
  categories,
  usage,
  search,
}: Readonly<CategoriesDesktopProps>) {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const colorOf = useMemo(() => createCategoryColors(categories), [categories]);
  const view = useMemo(() => buildCategoriesView(search), [search]);
  const hasQuery = foldCategoryName(query).length > 0;

  function showFilters(next: CategoryFilterValues) {
    void navigate({
      to: "/categories",
      search: next,
    });
  }

  function clearSearch() {
    setQuery("");
    searchRef.current?.focus();
  }

  function clearAll() {
    setQuery("");
    showFilters({});
    searchRef.current?.focus();
  }

  const emptyNotice =
    view.state === "invalid" ? (
      <InvalidCategoriesFilter errors={view.errors} />
    ) : (
      <NoMatchingCategories
        hasQuery={hasQuery}
        hasFilters={view.hasFilters}
        onClearSearch={clearSearch}
        onClearAll={clearAll}
      />
    );

  return (
    <Page layout="wide">
      <TitleBar title="Categories" />
      <TableCard className="overflow-clip">
        <CategoryDataTable
          categories={categories}
          usage={usage}
          view={view}
          query={query}
          colorOf={colorOf}
          toolbarStart={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-70 max-w-full shrink-0">
                <Search
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                />
                <Input
                  ref={searchRef}
                  type="search"
                  aria-label="Search categories"
                  placeholder="Search categories"
                  autoComplete="off"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  className="h-9 ps-9 sm:h-9"
                />
              </div>
              <CategoryToolbarChips view={view} onChange={showFilters} />
            </div>
          }
          toolbarEnd={
            <CategoryFilterPopover
              values={view.values}
              onChange={showFilters}
            />
          }
          empty={emptyNotice}
        />
      </TableCard>
    </Page>
  );
}

/** The desktop Categories page in neutral blocks: one full-width table card. */
export function CategoriesDesktopLoading() {
  return (
    <Page layout="wide" loading>
      <TitleBar title="Categories" />
      <output className="sr-only">Loading your records…</output>
      <div aria-hidden="true" className="contents">
        <TableCardSkeleton />
      </div>
    </Page>
  );
}
