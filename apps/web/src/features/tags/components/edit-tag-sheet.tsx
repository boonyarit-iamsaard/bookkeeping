import type { EditTagFormProps } from "@/features/tags/hooks/use-edit-tag-entry-form";
import { EditTagFormPhone } from "@/features/tags/screens/edit-tag-form.phone";
import { SheetHeader, SheetPortal } from "@/shared/components/ui/sheet";

/** The edit sheet a tag row opens in the phone list. */
export function EditTagSheet(form: Readonly<EditTagFormProps>) {
  return (
    <SheetPortal className="sm:h-auto sm:max-h-144">
      <SheetHeader subtitle={form.tag.name}>Edit tag</SheetHeader>
      <EditTagFormPhone {...form} />
    </SheetPortal>
  );
}
