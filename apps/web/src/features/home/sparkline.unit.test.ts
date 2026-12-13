import { describe, expect, test } from "vitest";
import { sparklinePaths } from "./sparkline";

describe("sparklinePaths", () => {
  test("breaks the line at a month with no records and dashes the running month", () => {
    expect(sparklinePaths([100n, null, 300n, 200n, 100n])).toEqual({
      solid: ["M0 42 L0 42", "M60 8 L90 25"],
      dashed: "M90 25 L120 42",
    });
  });

  test("draws a level line through equal months", () => {
    expect(sparklinePaths([5n, 5n])).toEqual({
      solid: ["M0 25 L0 25"],
      dashed: "M0 25 L120 25",
    });
  });

  test("draws nothing when no month has records", () => {
    expect(sparklinePaths([null, null])).toEqual({ solid: [], dashed: null });
  });
});
