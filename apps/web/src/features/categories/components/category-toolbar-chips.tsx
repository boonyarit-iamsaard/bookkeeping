import type {
  CategoriesView,
  CategoryFilterValues,
} from "@/features/categories/category-filters";
import { categoryFilterChips } from "@/features/categories/category-filters";
import { ToolbarFilterChips } from "@/shared/components/toolbar-filter-chips";

interface CategoryToolbarChipsProps {
  view: Readonly<CategoriesView>;
  onChange: (next: CategoryFilterValues) => void;
}

/**
 * Active Categories filters at the table toolbar's start: 28px chips with
 * individual remove buttons, invalid-value markers, and Clear all from two.
 */
export function CategoryToolbarChips({
  view,
  onChange,
}: Readonly<CategoryToolbarChipsProps>) {
  const chips = categoryFilterChips(view);

  return (
    <ToolbarFilterChips
      chips={chips}
      invalidDescription="Not a value Categories accepts"
      onRemove={onChange}
      onClearAll={() => onChange({})}
    />
  );
}
