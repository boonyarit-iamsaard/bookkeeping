import type { CategoryKind } from "@bookkeeping/domain/categories";
import { pluralize } from "@/shared/helpers/pluralize";

export const CATEGORY_KIND_LABELS: Record<CategoryKind, string> = {
  income: "Income",
  expense: "Expense",
};

/** "1 category", "3 categories": what a total covers. */
export function categoryCountLabel(count: number): string {
  return pluralize(count, ["category", "categories"]);
}

interface CategoryRowCountLabelInput {
  filtered: boolean;
  displayedCount: number;
  totalCount: number;
}

/** Footer count for the categories table: includes "of <total>" when filtered. */
export function categoryRowCountLabel({
  filtered,
  displayedCount,
  totalCount,
}: Readonly<CategoryRowCountLabelInput>): string {
  return filtered
    ? `${displayedCount} of ${categoryCountLabel(totalCount)}`
    : categoryCountLabel(displayedCount);
}

interface CategorySubtitleInput {
  kind: CategoryKind;
  name: string;
  parentName: string | null;
}

/** Subtitle for editing a category: "<Kind> · <Parent> › <Name>" or "<Kind> · <Name>". */
export function categorySubtitle({
  kind,
  name,
  parentName,
}: Readonly<CategorySubtitleInput>): string {
  const kindLabel = CATEGORY_KIND_LABELS[kind];
  return parentName
    ? `${kindLabel} · ${parentName} › ${name}`
    : `${kindLabel} · ${name}`;
}
