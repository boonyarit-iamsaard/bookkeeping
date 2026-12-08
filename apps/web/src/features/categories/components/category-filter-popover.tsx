import { ListFilter } from "lucide-react";
import type {
  CategoryFilterKey,
  CategoryFilterValues,
} from "@/features/categories/category-filters";
import {
  CATEGORY_FILTER_KEYS,
  CATEGORY_KIND_FILTERS,
  CATEGORY_USAGE_FILTERS,
  CATEGORY_USAGE_LABELS,
  changeCategoryFilter,
} from "@/features/categories/category-filters";
import { CATEGORY_KIND_LABELS } from "@/features/categories/category-labels";
import { FilterSelect } from "@/shared/components/filter-select";
import { Button } from "@/shared/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/shared/components/ui/popover";

interface CategoryFilterPopoverProps {
  values: Readonly<CategoryFilterValues>;
  onChange: (next: CategoryFilterValues) => void;
}

function Field({
  id,
  label,
  children,
}: Readonly<{
  id: string;
  label: string;
  children: React.ReactNode;
}>) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold">
      <label htmlFor={id}>{label}</label>
      {children}
    </div>
  );
}

function activeFilterCount(values: Readonly<CategoryFilterValues>) {
  return CATEGORY_FILTER_KEYS.filter((key) => values[key] !== undefined).length;
}

function CategoryFilterFields({
  values,
  onChange,
}: Readonly<CategoryFilterPopoverProps>) {
  function change(key: CategoryFilterKey) {
    return (value: string) =>
      onChange(changeCategoryFilter(values, { key, value }));
  }

  return (
    <search aria-label="Filter categories" className="flex flex-col gap-3">
      <Field id="category-kind" label="Kind">
        <FilterSelect
          id="category-kind"
          name="kind"
          value={values.kind ?? ""}
          onValueChange={change("kind")}
          allLabel="All"
          groups={[
            {
              options: CATEGORY_KIND_FILTERS.map((kind) => ({
                value: kind,
                label: CATEGORY_KIND_LABELS[kind],
              })),
            },
          ]}
        />
      </Field>
      <Field id="category-usage" label="Usage">
        <FilterSelect
          id="category-usage"
          name="usage"
          value={values.usage ?? ""}
          onValueChange={change("usage")}
          allLabel="All"
          groups={[
            {
              options: CATEGORY_USAGE_FILTERS.map((usage) => ({
                value: usage,
                label: CATEGORY_USAGE_LABELS[usage],
              })),
            },
          ]}
        />
      </Field>
    </search>
  );
}

/** Filters in the Categories table toolbar: a button counting active filters, opening Kind and Usage selectors. */
export function CategoryFilterPopover(
  props: Readonly<CategoryFilterPopoverProps>,
) {
  const count = activeFilterCount(props.values);
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="outline" size="sm" />}>
        <ListFilter aria-hidden="true" strokeWidth={1.75} />
        Filters{count > 0 ? ` · ${count}` : ""}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="max-h-(--available-height) w-[20rem] max-w-[calc(100vw-2rem)] [scrollbar-width:thin] [scrollbar-color:var(--border)_transparent] overflow-y-auto overscroll-contain p-4"
      >
        <CategoryFilterFields {...props} />
      </PopoverContent>
    </Popover>
  );
}
