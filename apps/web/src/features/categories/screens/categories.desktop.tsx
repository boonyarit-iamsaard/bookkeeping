import type {
  CategoryKind,
  CategorySummary,
} from "@bookkeeping/domain/categories";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Page } from "@/core/shell/page";
import { TitleBar } from "@/core/shell/title-bar";
import { createCategoryColors } from "@/features/categories/category-color";
import type {
  CategoriesSearch,
  CategoryFilterValues,
} from "@/features/categories/category-filters";
import {
  buildCategoriesView,
  filterCategories,
} from "@/features/categories/category-filters";
import { CategoryDataTable } from "@/features/categories/components/category-data-table";
import { CategoryFilterPopover } from "@/features/categories/components/category-filter-popover";
import { CategoryToolbarChips } from "@/features/categories/components/category-toolbar-chips";
import { KindSwitch } from "@/features/categories/components/kind-switch";
import { NewCategoryButton } from "@/features/categories/components/new-category-button";
import { useCategoryManagement } from "@/features/categories/hooks/use-category-management";
import { TableCard } from "@/shared/components/dashboard-card";
import { ErrorNotice } from "@/shared/components/error-notice";
import { SavedNotice } from "@/shared/components/saved-notice";
import { TableCardSkeleton } from "@/shared/components/skeleton";
import { buttonVariants } from "@/shared/components/ui/button";
import { cn } from "@/shared/helpers/cn";

interface CategoriesDesktopProps {
  categories: readonly CategorySummary[];
  /** Current entry counts by category id; absent means none. */
  usage: Readonly<Record<string, number>>;
  search: CategoriesSearch;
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
      <Link
        to="/categories"
        search={{}}
        className={buttonVariants({ variant: "secondary", size: "lg" })}
      >
        Clear filters
      </Link>
    </div>
  );
}

function NoMatchingCategories() {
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
          Try different filter choices, or clear the filters to see all your
          categories.
        </p>
      </div>
      <Link
        to="/categories"
        search={{}}
        className={buttonVariants({ variant: "secondary", size: "lg" })}
      >
        Clear filters
      </Link>
    </section>
  );
}

/** Unified full-width TableCard with URL-backed filters, column visibility, and parent-group pagination. */
export function CategoriesDesktop({
  categories,
  usage,
  search,
}: Readonly<CategoriesDesktopProps>) {
  const navigate = useNavigate();
  const [kind, setKind] = useState<CategoryKind>("expense");
  const colorOf = useMemo(() => createCategoryColors(categories), [categories]);
  const view = buildCategoriesView(search);
  // Stable groups keep the table's page across re-renders.
  const filteredGroups = useMemo(
    () =>
      filterCategories({
        categories,
        usage,
        view: buildCategoriesView(search),
      }),
    [categories, usage, search],
  );

  const { notice, announce, finishEdit } = useCategoryManagement();

  function showFilters(next: CategoryFilterValues) {
    void navigate({
      to: "/categories",
      search: next,
    });
  }

  const emptyNotice =
    view.state === "invalid" ? (
      <InvalidCategoriesFilter errors={view.errors} />
    ) : (
      <NoMatchingCategories />
    );

  return (
    <Page layout="wide">
      <TitleBar
        title="Categories"
        actions={
          <NewCategoryButton
            categories={categories}
            kind={kind}
            onCreated={announce}
            createLead={
              <div className="px-4 pb-2 sm:px-6">
                <KindSwitch kind={kind} onChange={setKind} />
              </div>
            }
          />
        }
      />
      <SavedNotice
        takeFocusOn={notice.takesFocus ? notice : undefined}
        className={cn(!notice.message && "sr-only")}
      >
        {notice.message}
      </SavedNotice>
      <TableCard className="overflow-clip">
        <CategoryDataTable
          groups={filteredGroups}
          totalCategoryCount={categories.length}
          filtered={view.hasFilters}
          colorOf={colorOf}
          usage={usage}
          onDone={finishEdit}
          toolbarStart={
            <CategoryToolbarChips view={view} onChange={showFilters} />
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
