import type { CategoryKind } from "@bookkeeping/domain/categories";

/** What the Category field takes on either shell: the sheet or the desktop list. */
export interface CategoryFieldProps {
  id: string;
  kind: CategoryKind;
  value: string;
  onSelect: (categoryId: string) => void;
  "aria-labelledby": string;
  "aria-describedby"?: string;
  invalid?: boolean;
  disabled?: boolean;
}
