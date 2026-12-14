import { describe, expect, test } from "vitest";
import type { TagSummary } from "@/features/tags/tag-search";
import {
  chosenFirst,
  chosenTags,
  sameTagName,
  searchTags,
  tagCountLabel,
  tagCreation,
  tagLimitNote,
  tagUsageLabel,
  toggleTag,
} from "@/features/tags/tag-search";

function tag(name: string, transactionCount = 0): TagSummary {
  return {
    id: `id-${name}`,
    name,
    transactionCount,
    lastUsedAt: null,
    lastUsedOn: null,
  };
}

// Suggestion order as the API sends it: recent and most used first.
const TAGS = [tag("Coffee", 12), tag("7-11", 8), tag("Café Amazon", 2)];

describe("chosenFirst", () => {
  test("puts the chosen tags first in choice order, then the rest as given", () => {
    const names = chosenFirst(TAGS, ["id-Café Amazon", "id-Coffee"]).map(
      (match) => match.name,
    );
    expect(names).toEqual(["Café Amazon", "Coffee", "7-11"]);
  });

  test("keeps the given order when nothing is chosen, and skips an unknown id", () => {
    expect(chosenFirst(TAGS, [])).toEqual(TAGS);
    expect(chosenFirst(TAGS, ["gone"])).toEqual(TAGS);
  });
});

describe("searchTags", () => {
  test("offers every tag in suggestion order for an empty query", () => {
    expect(searchTags(TAGS, "  ").matches).toEqual(TAGS);
    expect(searchTags(TAGS, "").exactMatch).toBeUndefined();
  });

  test("narrows by contained text, ignoring case and accents, keeping the order", () => {
    expect(searchTags(TAGS, "CAF").matches.map((match) => match.name)).toEqual([
      "Café Amazon",
    ]);
    expect(searchTags(TAGS, "fe").matches.map((match) => match.name)).toEqual([
      "Coffee",
      "Café Amazon",
    ]);
  });

  test("finds the tag that already holds a name under the uniqueness rule", () => {
    expect(searchTags(TAGS, "  coffee ").exactMatch?.name).toBe("Coffee");
    expect(searchTags(TAGS, "Coff").exactMatch).toBeUndefined();
  });
});

describe("sameTagName", () => {
  test("ignores surrounding whitespace and case but not inner spacing", () => {
    expect(sameTagName(" 7-11 ", "7-11")).toBe(true);
    expect(sameTagName("Hay Day", "hay day")).toBe(true);
    expect(sameTagName("Hay Day", "HayDay")).toBe(false);
  });
});

describe("tagUsageLabel", () => {
  test("counts the transactions carrying a tag", () => {
    expect(tagUsageLabel(0)).toBe("Not on any transaction");
    expect(tagUsageLabel(1)).toBe("1 transaction");
    expect(tagUsageLabel(12)).toBe("12 transactions");
  });
});

describe("tagCountLabel", () => {
  test("counts the owner's tags", () => {
    expect(tagCountLabel(1)).toBe("1 tag");
    expect(tagCountLabel(12)).toBe("12 tags");
  });
});

describe("toggleTag", () => {
  test("adds a tag, or takes a chosen one away", () => {
    expect(toggleTag(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleTag(["a", "b"], "a")).toEqual(["b"]);
  });

  test("never adds a sixth tag", () => {
    expect(toggleTag(["a", "b", "c", "d", "e"], "f")).toEqual([
      "a",
      "b",
      "c",
      "d",
      "e",
    ]);
  });
});

describe("tagLimitNote", () => {
  test("counts the chosen tags against the limit of five", () => {
    expect(tagLimitNote(0)).toBe("0 of 5 chosen");
    expect(tagLimitNote(4)).toBe("4 of 5 chosen");
  });

  test("at the limit, says how to add another", () => {
    expect(tagLimitNote(5)).toBe("5 of 5 chosen. Remove one to add another.");
  });
});

describe("chosenTags", () => {
  test("lists the chosen tags in choice order, skipping any no longer there", () => {
    expect(
      chosenTags(TAGS, ["id-Café Amazon", "id-gone", "id-Coffee"]).map(
        (chosen) => chosen.name,
      ),
    ).toEqual(["Café Amazon", "Coffee"]);
  });
});

describe("tagCreation", () => {
  const base = { tags: TAGS, value: [], pending: false };

  test("offers a typed name that matches no tag as a new tag", () => {
    expect(tagCreation({ ...base, query: " Lunch " })).toMatchObject({
      typed: "Lunch",
      offerCreate: true,
      canCreate: true,
      caption: "New tag",
    });
    expect(tagCreation({ ...base, query: "coffee" }).offerCreate).toBe(false);
  });

  test("blocks a name over the limit, a create in flight, and a full set", () => {
    expect(tagCreation({ ...base, query: "x".repeat(41) })).toMatchObject({
      tooLong: true,
      canCreate: false,
      caption: "Names can be at most 40 characters",
    });
    expect(
      tagCreation({ ...base, query: "Lunch", pending: true }),
    ).toMatchObject({ canCreate: false, caption: "Creating…" });
    const full = tagCreation({
      ...base,
      value: ["a", "b", "c", "d", "e"],
      query: "Lunch",
    });
    expect(full).toMatchObject({ full: true, canCreate: false });
  });
});
