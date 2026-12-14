import { Page } from "@/core/shell/page";
import { TitleBar } from "@/core/shell/title-bar";
import { EmptyTags } from "@/features/tags/components/tag-list";
import { TagTable } from "@/features/tags/components/tag-table";
import { useTagManagement } from "@/features/tags/hooks/use-tag-management";
import type { TagSummary } from "@/features/tags/tag-search";
import { TableCard } from "@/shared/components/dashboard-card";
import { SavedNotice } from "@/shared/components/saved-notice";
import { TableCardSkeleton } from "@/shared/components/skeleton";
import { cn } from "@/shared/helpers/cn";

interface TagsDesktopProps {
  tags: readonly TagSummary[];
}

/** The cap keeps a tag's figures one glance from its name on a wide screen. */
const CARD_WIDTH = "w-full max-w-[48rem]";

/** One table card, capped and aligned to the column's start. */
export function TagsDesktop({ tags }: Readonly<TagsDesktopProps>) {
  const { notice, finish } = useTagManagement();
  return (
    <Page layout="wide">
      <TitleBar title="Tags" />
      {/* Capped with the card, so the notice reads as the table's own. */}
      <SavedNotice
        takeFocusOn={notice.takesFocus ? notice : undefined}
        className={notice.message ? CARD_WIDTH : "sr-only"}
      >
        {notice.message}
      </SavedNotice>
      {tags.length === 0 ? (
        <div className={CARD_WIDTH}>
          <EmptyTags />
        </div>
      ) : (
        <TableCard className={cn(CARD_WIDTH, "overflow-clip")}>
          <TagTable tags={tags} onDone={finish} />
        </TableCard>
      )}
    </Page>
  );
}

/** The desktop Tags page in neutral blocks: the table card, at its width. */
export function TagsDesktopLoading() {
  return (
    <Page layout="wide" loading>
      <TitleBar title="Tags" />
      <output className="sr-only">Loading your records…</output>
      <div aria-hidden="true" className="contents">
        <TableCardSkeleton rows={4} className={CARD_WIDTH} />
      </div>
    </Page>
  );
}
