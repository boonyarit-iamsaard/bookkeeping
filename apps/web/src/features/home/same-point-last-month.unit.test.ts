import { describe, expect, test } from "vitest";
import {
  formatComparisonRange,
  samePointLastMonth,
} from "./same-point-last-month";

describe("samePointLastMonth", () => {
  test("runs from last month's first day to the same day of the month", () => {
    expect(samePointLastMonth("2026-12-13")).toEqual({
      start: "2026-11-01",
      end: "2026-11-13",
    });
  });

  test("on the first of the month is last month's first day alone", () => {
    expect(samePointLastMonth("2026-12-01")).toEqual({
      start: "2026-11-01",
      end: "2026-11-01",
    });
  });

  test("on the 31st after a 28-day month is the whole of that month", () => {
    expect(samePointLastMonth("2027-03-31")).toEqual({
      start: "2027-02-01",
      end: "2027-02-28",
    });
  });

  test("on the 30th after a 29-day February is the whole of February", () => {
    expect(samePointLastMonth("2028-03-30")).toEqual({
      start: "2028-02-01",
      end: "2028-02-29",
    });
  });

  test("on the 31st after a 30-day month ends on that month's 30th", () => {
    expect(samePointLastMonth("2026-12-31")).toEqual({
      start: "2026-11-01",
      end: "2026-11-30",
    });
  });

  test("in January reaches back into December of the year before", () => {
    expect(samePointLastMonth("2027-01-15")).toEqual({
      start: "2026-12-01",
      end: "2026-12-15",
    });
  });
});

describe("formatComparisonRange", () => {
  test("names part of a month by its days", () => {
    expect(
      formatComparisonRange({ start: "2026-11-01", end: "2026-11-13" }),
    ).toBe("1–13 Nov");
  });

  test("names a single day by itself", () => {
    expect(
      formatComparisonRange({ start: "2026-11-01", end: "2026-11-01" }),
    ).toBe("1 Nov");
  });

  test("names a whole month by the month alone", () => {
    expect(
      formatComparisonRange({ start: "2027-02-01", end: "2027-02-28" }),
    ).toBe("Feb");
  });
});
