import { useSuspenseQuery } from "@tanstack/react-query";
import { useLocation } from "@tanstack/react-router";
import { createContext, useCallback, useContext, useState } from "react";
import { tagQueries } from "@/core/api/queries";
import { EditTagFormDesktop } from "@/features/tags/screens/edit-tag-form.desktop";
import { tagUsageLabel } from "@/features/tags/tag-search";
import {
  EntryDrawer,
  EntrySavedNotice,
  useEntryDrawer,
} from "@/shared/components/form/entry-drawer";

/** The row control that opened the drawer: the tag's name or its menu button. */
export type TagDrawerOpener = "name" | "menu";

export interface OpenEditTagOptions {
  tagId: string;
  tagName: string;
  transactionCount: number;
  opener?: TagDrawerOpener;
}

type OpenEditTagFn = (options: Readonly<OpenEditTagOptions>) => void;

interface TagDrawerView {
  kind: "edit";
  tagId: string;
  tagName: string;
  transactionCount: number;
  opener: TagDrawerOpener;
}

interface TagDrawerSaved {
  tagId: string;
  message: string;
}

const OpenEditTagDrawer = createContext<OpenEditTagFn | null>(null);
const DrawerSavedTagId = createContext<string | undefined>(undefined);

/**
 * Opens Edit tag in the desktop right-hand drawer, or returns null below
 * 1024px so triggers fall back to phone sheets.
 */
export function useOpenEditTagDrawer(): OpenEditTagFn | null {
  return useContext(OpenEditTagDrawer);
}

/** The tag id just renamed or merged from the desktop drawer on this route, if any. */
export function useDrawerSavedTagId(): string | undefined {
  return useContext(DrawerSavedTagId);
}

const OPENER_SELECTOR: Readonly<Record<TagDrawerOpener, string>> = {
  name: "[data-tag-row]",
  menu: "[aria-haspopup]",
};

/** The opener in a tag's row, if the row is still on screen. */
function returnTarget(tagId: string, opener: TagDrawerOpener) {
  return (
    document
      .querySelector(`[data-tag-row="${CSS.escape(tagId)}"]`)
      ?.closest("tr")
      ?.querySelector<HTMLElement>(OPENER_SELECTOR[opener]) ?? null
  );
}

function drawerSubtitle(view: Readonly<TagDrawerView> | null) {
  if (!view) {
    return undefined;
  }
  return `${view.tagName} · ${tagUsageLabel(view.transactionCount)}`;
}

function drawerViewKey(
  view: Readonly<TagDrawerView> | null,
  generation: number,
) {
  return view ? `edit:${view.tagId}:${generation}` : undefined;
}

interface EditTagDrawerContentProps {
  tagId: string;
  onDirtyChange: (dirty: boolean) => void;
  onSaved: (saved: TagDrawerSaved) => void;
  onDeleted: (message: string) => void;
  onCancel: () => void;
}

function EditTagDrawerContent({
  tagId,
  onDirtyChange,
  onSaved,
  onDeleted,
  onCancel,
}: Readonly<EditTagDrawerContentProps>) {
  const { data: collection } = useSuspenseQuery(tagQueries.list());
  const tags = collection.items;
  const tag = tags.find((candidate) => candidate.id === tagId);
  if (!tag) {
    throw new Error("Tag not found");
  }

  return (
    <EditTagFormDesktop
      tag={tag}
      others={tags.filter((other) => other.id !== tag.id)}
      onDirtyChange={onDirtyChange}
      onCancel={onCancel}
      onDone={(outcome) => {
        if (outcome.operation === "rename") {
          onSaved({
            tagId: outcome.tag.id,
            message: outcome.merged
              ? `${tag.name} merged into ${outcome.tag.name}.`
              : `${tag.name} is now ${outcome.tag.name}.`,
          });
          return;
        }
        onDeleted(
          tag.transactionCount === 0
            ? `${tag.name} deleted.`
            : `${tag.name} deleted and taken off its ${tagUsageLabel(tag.transactionCount)}.`,
        );
      }}
    />
  );
}

interface TagDrawerProps {
  children: React.ReactNode;
}

/**
 * Desktop shell-level tag drawer host. Keeps Edit tag inside `EntryDrawerGroup`
 * so opening another entry drawer closes it instead of stacking, and routes
 * rename, merge, and deletion notices through `EntrySavedNotice`.
 */
export function TagDrawer({ children }: Readonly<TagDrawerProps>) {
  const { href } = useLocation();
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
  } = useEntryDrawer<TagDrawerView, TagDrawerSaved>();
  const [deletedMessage, setDeletedMessage] = useState<string | null>(null);
  const [highlighted, setHighlighted] = useState<{
    href: string;
    tagId: string;
  } | null>(null);

  if (highlighted && highlighted.href !== href) {
    setHighlighted(null);
  }

  const openEditTag = useCallback<OpenEditTagFn>(
    ({ tagId, tagName, transactionCount, opener = "name" }) => {
      setDeletedMessage(null);
      setHighlighted(null);
      open({ kind: "edit", tagId, tagName, transactionCount, opener });
    },
    [open],
  );

  const handleSaved = useCallback(
    (outcome: Readonly<TagDrawerSaved>) => {
      setHighlighted({ href, tagId: outcome.tagId });
      host.onSaved(outcome);
    },
    [href, host],
  );

  const handleDeleted = useCallback(
    (message: string) => {
      setDeletedMessage(message);
      setHighlighted(null);
      host.onDeleted?.();
    },
    [host],
  );

  const handleDismissDeleted = useCallback(() => {
    dismissDeleted();
    setDeletedMessage(null);
  }, [dismissDeleted]);

  return (
    <OpenEditTagDrawer.Provider value={openEditTag}>
      <DrawerSavedTagId.Provider value={highlighted?.tagId}>
        {children}
        {saved !== null && (
          <EntrySavedNotice
            key={`saved:${generation}`}
            autoDismiss
            onDismiss={dismissSaved}
          >
            {saved.message}
          </EntrySavedNotice>
        )}
        {deleted !== null && !deleted.inDrawer && (
          <EntrySavedNotice
            key={`deleted:${generation}`}
            autoDismiss
            onDismiss={handleDismissDeleted}
          >
            {deletedMessage ?? "Tag deleted."}
          </EntrySavedNotice>
        )}
        <EntryDrawer
          {...drawer}
          title="Edit tag"
          subtitle={drawerSubtitle(activeView)}
          viewKey={drawerViewKey(activeView, generation)}
          finalFocus={
            activeView
              ? () => returnTarget(activeView.tagId, activeView.opener)
              : undefined
          }
          loadError="This tag could not load. Try again; nothing has been saved."
        >
          {activeView && (
            <EditTagDrawerContent
              key={`${activeView.tagId}:${generation}`}
              tagId={activeView.tagId}
              onDirtyChange={host.onDirtyChange}
              onSaved={handleSaved}
              onDeleted={handleDeleted}
              onCancel={close}
            />
          )}
        </EntryDrawer>
      </DrawerSavedTagId.Provider>
    </OpenEditTagDrawer.Provider>
  );
}
