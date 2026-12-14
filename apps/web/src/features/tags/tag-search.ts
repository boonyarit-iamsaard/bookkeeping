import {
  MAX_TAG_NAME_LENGTH,
  MAX_TAGS_PER_TRANSACTION,
  normalizeTagName,
} from "@bookkeeping/domain/tags";
import type { components } from "@/core/api/openapi.gen";
import { pluralize } from "@/shared/helpers/pluralize";

export type TagSummary = components["schemas"]["TagSummary"];

export interface TagSearchResult {
  /** The tags whose names contain the query, still in suggestion order. */
  matches: readonly TagSummary[];
  /** The tag already holding exactly this name under the uniqueness rule. */
  exactMatch: TagSummary | undefined;
}

/** Forgiving for search: trimmed, case-folded, diacritics stripped. */
function foldName(text: string): string {
  return normalizeTagName(text)
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

/** The uniqueness rule exactly as the server applies it: trim, then case. */
export function sameTagName(a: string, b: string): boolean {
  return (
    normalizeTagName(a).toLowerCase() === normalizeTagName(b).toLowerCase()
  );
}

/**
 * The tags matching a query. The API already ranks them most recent and most
 * used first, so narrowing keeps that order; an empty query is every tag.
 */
export function searchTags(
  tags: readonly TagSummary[],
  query: string,
): TagSearchResult {
  const needle = foldName(query);
  return {
    matches: needle
      ? tags.filter((tag) => foldName(tag.name).includes(needle))
      : tags,
    exactMatch: needle
      ? tags.find((tag) => sameTagName(tag.name, query))
      : undefined,
  };
}

/** The chosen tags in choice order, skipping any no longer in the catalog. */
export function chosenTags(
  tags: readonly TagSummary[],
  value: readonly string[],
): TagSummary[] {
  return value.flatMap((tagId) => {
    const tag = tags.find((candidate) => candidate.id === tagId);
    return tag ? [tag] : [];
  });
}

/** The order a filter list opens in: the chosen tags first, in choice order, then the rest as given. */
export function chosenFirst(
  tags: readonly TagSummary[],
  value: readonly string[],
): TagSummary[] {
  const leading = chosenTags(tags, value);
  return [
    ...leading,
    ...tags.filter((tag) => !leading.some(({ id }) => id === tag.id)),
  ];
}

interface TagCreationOptions {
  tags: readonly TagSummary[];
  value: readonly string[];
  query: string;
  /** A create is already in flight. */
  pending: boolean;
}

/** What the Tags list offers for the typed text, and whether it can create it. */
export interface TagCreation extends TagSearchResult {
  typed: string;
  full: boolean;
  tooLong: boolean;
  /** The typed name matches no tag, so the list offers to create it. */
  offerCreate: boolean;
  canCreate: boolean;
  /** The create row's caption: why it is blocked, or what it does. */
  caption: string;
}

export function tagCreation({
  tags,
  value,
  query,
  pending,
}: Readonly<TagCreationOptions>): TagCreation {
  const typed = normalizeTagName(query);
  const search = searchTags(tags, query);
  const full = value.length >= MAX_TAGS_PER_TRANSACTION;
  const tooLong = typed.length > MAX_TAG_NAME_LENGTH;
  const offerCreate = typed.length > 0 && !search.exactMatch;
  let caption = "New tag";
  if (tooLong) {
    caption = `Names can be at most ${MAX_TAG_NAME_LENGTH} characters`;
  } else if (pending) {
    caption = "Creating…";
  }
  return {
    ...search,
    typed,
    full,
    tooLong,
    offerCreate,
    canCreate: offerCreate && !full && !tooLong && !pending,
    caption,
  };
}

/** The chosen set with one tag added or taken away, never past the limit. */
export function toggleTag(value: readonly string[], tagId: string): string[] {
  if (value.includes(tagId)) {
    return value.filter((id) => id !== tagId);
  }
  return value.length < MAX_TAGS_PER_TRANSACTION
    ? [...value, tagId]
    : [...value];
}

/** The desktop list's footer: "2 of 5 chosen", and at the limit how to add another. */
export function tagLimitNote(chosenCount: number): string {
  const note = `${chosenCount} of ${MAX_TAGS_PER_TRANSACTION} chosen`;
  return chosenCount >= MAX_TAGS_PER_TRANSACTION
    ? `${note}. Remove one to add another.`
    : note;
}

/** "12 transactions", "1 transaction", "Not on any transaction". */
export function tagUsageLabel(count: number): string {
  if (count === 0) {
    return "Not on any transaction";
  }
  return pluralize(count, "transaction");
}

/** "1 tag", "12 tags". */
export function tagCountLabel(count: number): string {
  return pluralize(count, "tag");
}
