import type {
  CategoryKind,
  CategorySummary,
} from "@bookkeeping/domain/categories";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import { categoryQueries } from "@/core/api/queries";
import { createCategoryColors } from "@/features/categories/category-color";
import { categorySubtitle } from "@/features/categories/category-labels";
import type { CreateCategoryOutcome } from "@/features/categories/category-mutations";
import { CreateCategoryForm } from "@/features/categories/components/create-category-form";
import { entriesLabel } from "@/features/categories/components/edit-category-form-sections";
import { KIND_OPTIONS } from "@/features/categories/components/kind-switch";
import { EditCategoryFormDesktop } from "@/features/categories/screens/edit-category-form.desktop";
import {
  EntryDrawer,
  EntrySavedNotice,
  useEntryDrawer,
} from "@/shared/components/form/entry-drawer";
import { Field, FieldLabel } from "@/shared/components/ui/field";
import { SegmentedControl } from "@/shared/components/ui/segmented-control";

export interface OpenNewCategoryOptions {
  kind?: CategoryKind;
  parentId?: string;
}

export interface OpenEditCategoryOptions {
  categoryId: string;
  subtitle?: string;
}

type OpenNewCategoryFn = (options?: Readonly<OpenNewCategoryOptions>) => void;
type OpenEditCategoryFn = (options: Readonly<OpenEditCategoryOptions>) => void;

type CategoryDrawerView =
  | {
      kind: "new";
      categoryKind?: CategoryKind;
      parentId?: string;
    }
  | {
      kind: "edit";
      categoryId: string;
      subtitle?: string;
    };

type CategoryDrawerSaved =
  | { kind: "created"; category: CategorySummary; subtitle: string }
  | { kind: "updated"; category: CategorySummary; subtitle: string };

interface DrawerSavedCategory {
  id: string | undefined;
  reportVisible: (visible: boolean) => void;
}

const OpenNewCategoryDrawer = createContext<OpenNewCategoryFn | null>(null);
const OpenEditCategoryDrawer = createContext<OpenEditCategoryFn | null>(null);
const DrawerSavedCategoryContext = createContext<DrawerSavedCategory | null>(
  null,
);

/**
 * Opens New category in the desktop right-hand drawer, or returns null below
 * 1024px so triggers fall back to phone sheets.
 */
export function useOpenNewCategoryDrawer(): OpenNewCategoryFn | null {
  return useContext(OpenNewCategoryDrawer);
}

/**
 * Opens Edit category in the desktop right-hand drawer, or returns null below
 * 1024px so triggers fall back to phone sheets.
 */
export function useOpenEditCategoryDrawer(): OpenEditCategoryFn | null {
  return useContext(OpenEditCategoryDrawer);
}

/**
 * Reports whether the category just saved from the drawer is among `shownIds`,
 * so the floating notice appears only when it is hidden by filters, and returns
 * its id to highlight.
 */
export function useDrawerSavedCategoryHighlight(
  shownIds: readonly string[],
): string | undefined {
  const saved = useContext(DrawerSavedCategoryContext);
  const id = saved?.id;
  const visible = Boolean(id && shownIds.includes(id));
  const report = saved?.reportVisible;
  useLayoutEffect(() => {
    report?.(visible);
    return () => report?.(false);
  }, [report, visible]);
  return id;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function removalNoticeMessage({
  categoryName,
  parentName,
  reassigned,
}: Readonly<{
  categoryName: string;
  parentName: string | null;
  reassigned: number;
}>): string {
  const destination = parentName ?? "Uncategorized";
  return reassigned === 0
    ? `${categoryName} removed.`
    : `${categoryName} removed. ${capitalize(entriesLabel(reassigned))} moved to ${destination}.`;
}

function drawerTitle(view: CategoryDrawerView | null): string {
  return view?.kind === "edit" ? "Edit category" : "New category";
}

function drawerViewKey(
  view: CategoryDrawerView | null,
  generation: number,
): string | undefined {
  if (!view) {
    return undefined;
  }
  return view.kind === "edit"
    ? `edit:${view.categoryId}:${generation}`
    : `new:${view.categoryKind ?? ""}:${view.parentId ?? ""}:${generation}`;
}

function drawerLoadError(view: CategoryDrawerView | null): string {
  return view?.kind === "edit"
    ? "This category could not load. Try again; nothing has been saved."
    : "This form could not load. Try again; nothing has been saved.";
}

interface NewCategoryDrawerContentProps {
  initialKind?: CategoryKind;
  initialParentId?: string;
  onDirtyChange: (dirty: boolean) => void;
  onSaved: (saved: CategoryDrawerSaved) => void;
  onCancel: () => void;
}

function NewCategoryDrawerContent({
  initialKind = "expense",
  initialParentId,
  onDirtyChange,
  onSaved,
  onCancel,
}: Readonly<NewCategoryDrawerContentProps>) {
  const { data: collection } = useSuspenseQuery(categoryQueries.list());
  const kindId = useId();
  const [kind, setKind] = useState<CategoryKind>(initialKind);
  const [formDirty, setFormDirty] = useState(false);

  useEffect(() => {
    onDirtyChange(formDirty || kind !== initialKind);
  }, [onDirtyChange, formDirty, kind, initialKind]);

  function handleCreated(outcome: Readonly<CreateCategoryOutcome>) {
    const parentName =
      outcome.createdParent?.name ??
      (outcome.category.parentId
        ? (collection.items.find(
            (candidate) => candidate.id === outcome.category.parentId,
          )?.name ?? null)
        : null);
    onSaved({
      kind: "created",
      category: outcome.category,
      subtitle: categorySubtitle({
        kind: outcome.category.kind,
        name: outcome.category.name,
        parentName,
      }),
    });
  }

  return (
    <CreateCategoryForm
      key={kind}
      hosted
      kind={kind}
      categories={collection.items}
      initialName=""
      initialParentId={kind === initialKind ? initialParentId : undefined}
      cancelLabel="Cancel"
      submitLabel="Create category"
      onDirtyChange={setFormDirty}
      onCreated={handleCreated}
      onCancel={onCancel}
      lead={
        <Field>
          <FieldLabel id={kindId}>Kind</FieldLabel>
          <SegmentedControl
            aria-labelledby={kindId}
            options={KIND_OPTIONS}
            value={kind}
            onValueChange={setKind}
            className="sm:h-10"
          />
        </Field>
      }
    />
  );
}

interface EditCategoryDrawerContentProps {
  categoryId: string;
  onDirtyChange: (dirty: boolean) => void;
  onSaved: (saved: CategoryDrawerSaved) => void;
  onRemoved: (message: string) => void;
  onCancel: () => void;
}

function EditCategoryDrawerContent({
  categoryId,
  onDirtyChange,
  onSaved,
  onRemoved,
  onCancel,
}: Readonly<EditCategoryDrawerContentProps>) {
  const { data: categoryCollection } = useSuspenseQuery(categoryQueries.list());
  const { data: usageCollection } = useSuspenseQuery(categoryQueries.usage());
  const categories = categoryCollection.items;
  const category = categories.find((item) => item.id === categoryId);
  if (!category) {
    throw new Error("Category not found");
  }

  const colorOf = createCategoryColors(categories);
  const parentName = category.parentId
    ? (categories.find((item) => item.id === category.parentId)?.name ?? null)
    : null;
  const childCount = categories.filter(
    (item) => item.parentId === category.id,
  ).length;
  const entries =
    usageCollection.items.find((entry) => entry.categoryId === category.id)
      ?.transactions ?? 0;

  return (
    <EditCategoryFormDesktop
      category={category}
      color={colorOf(category.id)}
      removal={{ parentName, childCount, entries }}
      onDirtyChange={onDirtyChange}
      onCancel={onCancel}
      onDone={(outcome) => {
        if (outcome.operation === "update") {
          onSaved({
            kind: "updated",
            category: outcome.category,
            subtitle: categorySubtitle({
              kind: outcome.category.kind,
              name: outcome.category.name,
              parentName,
            }),
          });
          return;
        }
        onRemoved(
          removalNoticeMessage({
            categoryName: category.name,
            parentName,
            reassigned: outcome.reassigned,
          }),
        );
      }}
    />
  );
}

interface CategoryDrawerProps {
  children: React.ReactNode;
}

/**
 * Desktop shell-level category drawer host. Keeps New category and Edit
 * category over the current screen without changing the URL; Save closes it,
 * refreshes reads in place, and leaves a floating notice when needed.
 */
export function CategoryDrawer({ children }: Readonly<CategoryDrawerProps>) {
  const {
    activeView,
    generation,
    saved,
    deleted,
    open,
    close,
    dismissSaved,
    dismissDeleted,
    drawer,
    host,
  } = useEntryDrawer<CategoryDrawerView, CategoryDrawerSaved>();
  const [visibleOnScreen, setVisibleOnScreen] = useState(false);
  const [removedMessage, setRemovedMessage] = useState<string | null>(null);

  const openNewCategory = useCallback<OpenNewCategoryFn>(
    (options) => {
      setRemovedMessage(null);
      open({
        kind: "new",
        categoryKind: options?.kind,
        parentId: options?.parentId,
      });
    },
    [open],
  );

  const openEditCategory = useCallback<OpenEditCategoryFn>(
    ({ categoryId, subtitle }) => {
      setRemovedMessage(null);
      open({ kind: "edit", categoryId, subtitle });
    },
    [open],
  );

  const handleRemoved = useCallback(
    (message: string) => {
      setRemovedMessage(message);
      host.onDeleted?.();
    },
    [host],
  );

  const handleDismissDeleted = useCallback(() => {
    dismissDeleted();
    setRemovedMessage(null);
  }, [dismissDeleted]);

  const savedId = saved?.category.id;
  const savedCategory = useMemo<DrawerSavedCategory>(
    () => ({ id: savedId, reportVisible: setVisibleOnScreen }),
    [savedId],
  );

  return (
    <OpenNewCategoryDrawer.Provider value={openNewCategory}>
      <OpenEditCategoryDrawer.Provider value={openEditCategory}>
        <DrawerSavedCategoryContext.Provider value={savedCategory}>
          {children}
          {saved !== null && !visibleOnScreen && (
            <EntrySavedNotice
              key={`saved:${generation}`}
              onDismiss={dismissSaved}
            >
              <span className="font-semibold">Saved.</span>{" "}
              <button
                type="button"
                onClick={() =>
                  openEditCategory({
                    categoryId: saved.category.id,
                    subtitle: saved.subtitle,
                  })
                }
                className="text-link cursor-pointer font-semibold underline underline-offset-4"
              >
                Edit category
              </button>
            </EntrySavedNotice>
          )}
          {deleted !== null && !deleted.inDrawer && (
            <EntrySavedNotice
              key={`deleted:${generation}`}
              autoDismiss
              onDismiss={handleDismissDeleted}
            >
              {removedMessage ?? "Category removed."}
            </EntrySavedNotice>
          )}
          <EntryDrawer
            {...drawer}
            title={drawerTitle(activeView)}
            subtitle={
              activeView?.kind === "edit" ? activeView.subtitle : undefined
            }
            viewKey={drawerViewKey(activeView, generation)}
            loadError={drawerLoadError(activeView)}
          >
            {activeView?.kind === "new" && (
              <NewCategoryDrawerContent
                key={generation}
                initialKind={activeView.categoryKind}
                initialParentId={activeView.parentId}
                onDirtyChange={host.onDirtyChange}
                onSaved={host.onSaved}
                onCancel={close}
              />
            )}
            {activeView?.kind === "edit" && (
              <EditCategoryDrawerContent
                key={`${activeView.categoryId}:${generation}`}
                categoryId={activeView.categoryId}
                onDirtyChange={host.onDirtyChange}
                onSaved={host.onSaved}
                onRemoved={handleRemoved}
                onCancel={close}
              />
            )}
          </EntryDrawer>
        </DrawerSavedCategoryContext.Provider>
      </OpenEditCategoryDrawer.Provider>
    </OpenNewCategoryDrawer.Provider>
  );
}
