import { describe, expect, test } from "vitest";
import { balanceDateOf, reportMonthOf } from "./report-month";

describe("the report month for a Bangkok date", () => {
  test("is the date's calendar month", () => {
    expect(reportMonthOf("2026-09-23")).toBe("2026-09");
  });

  test("keeps the date's month on its last day", () => {
    expect(reportMonthOf("2026-12-31")).toBe("2026-12");
  });
});

describe("the balance date of a report month", () => {
  test("is Today when the month is the current report month", () => {
    expect(balanceDateOf("2026-09", "2026-09-23")).toBe("2026-09-23");
  });

  test("is the last calendar day of a past month", () => {
    expect(balanceDateOf("2026-04", "2026-09-23")).toBe("2026-04-30");
    expect(balanceDateOf("2026-07", "2026-09-23")).toBe("2026-07-31");
    expect(balanceDateOf("2026-02", "2026-09-23")).toBe("2026-02-28");
    expect(balanceDateOf("2024-02", "2026-09-23")).toBe("2024-02-29");
  });
});
