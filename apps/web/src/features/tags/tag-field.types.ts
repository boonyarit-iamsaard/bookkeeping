/** What the Tags field takes on either shell: the sheet or the desktop list. */
export interface TagFieldProps {
  id: string;
  value: readonly string[];
  onChange: (tagIds: string[]) => void;
  "aria-labelledby": string;
  "aria-describedby"?: string;
  invalid?: boolean;
  disabled?: boolean;
}
