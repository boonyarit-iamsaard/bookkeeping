import { describe, expect, test } from "vitest";
import { dateRangeQuerySchema } from "./report-range.routes.js";

describe("dateRangeQuerySchema", () => {
  test("accepts a single day and a range across a month boundary", () => {
    for (const query of [
      { start: "2026-09-10", end: "2026-09-10" },
      { start: "2026-09-30", end: "2026-10-01" },
      { start: "2028-02-29", end: "2028-03-01" },
    ]) {
      expect(dateRangeQuerySchema.parse(query)).toEqual(query);
    }
  });

  test("rejects a missing, malformed or impossible date, a reversed range and unknown fields", () => {
    const rejects = (query: unknown) =>
      expect(dateRangeQuerySchema.safeParse(query).success).toBe(false);
    rejects({});
    rejects({ start: "2026-09-10" });
    rejects({ start: "2026-09-10", end: "2026-9-11" });
    rejects({ start: "2026-02-30", end: "2026-03-01" });
    rejects({ start: "0000-12-31", end: "2026-03-01" });
    rejects({ start: "2026-09-11", end: "2026-09-10" });
    rejects({ start: "2026-09-10", end: "2026-09-11", month: "2026-09" });
  });
});
