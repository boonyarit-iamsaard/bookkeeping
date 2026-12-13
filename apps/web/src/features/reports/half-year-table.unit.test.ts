import { describe, expect, test } from "vitest";
import type { ClosingBalances } from "./balance-trend";
import { createHalfYearTable } from "./half-year-table";
import type { MonthlyReport } from "./trend-series";

function money(value: string) {
  return { value, currency: "THB" as const };
}

function monthly(month: string, transactionCount = 1): MonthlyReport {
  return {
    month,
    income: money("100.00"),
    grossExpenses: money("-40.00"),
    refunds: money("0.00"),
    netExpenses: money("-40.00"),
    net: money("60.00"),
    transactionCount,
  };
}

function closing(month: string, totals: readonly (string | null)[]) {
  return {
    month,
    entries: totals.map((total, index) => ({
      date: `${month}-${String(index + 1).padStart(2, "0")}`,
      total: total === null ? null : money(total),
    })),
  } satisfies ClosingBalances;
}

const TODAY = "2026-12-13";

function table(selectedMonth: string, today = TODAY) {
  return createHalfYearTable({
    selectedMonth,
    today,
    reports: [],
    closingBalances: [],
  });
}

describe("the half-year window", () => {
  test("is January to June for a month in the first half", () => {
    const result = table("2026-03");
    expect(result.columns.map((column) => column.month)).toEqual([
      "2026-01",
      "2026-02",
      "2026-03",
      "2026-04",
      "2026-05",
      "2026-06",
    ]);
    expect(result.heading).toBe("January – June 2026");
  });

  test("is July to December for a month in the second half", () => {
    const result = table("2026-07");
    expect(result.columns.map((column) => column.label)).toEqual([
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ]);
    expect(result.heading).toBe("July – December 2026");
  });
});

describe("each column's figures", () => {
  test("are the month's Income, Net expenses, Net and closing Total balance", () => {
    const result = createHalfYearTable({
      selectedMonth: "2026-11",
      today: TODAY,
      reports: [monthly("2026-11")],
      closingBalances: [closing("2026-11", ["10.00", "25.50"])],
    });
    const november = result.columns[4];
    expect(november).toMatchObject({
      month: "2026-11",
      income: money("100.00"),
      netExpenses: money("-40.00"),
      net: money("60.00"),
      totalBalance: money("25.50"),
    });
  });

  test("are empty for a month with no records, which still has its Total balance", () => {
    const result = createHalfYearTable({
      selectedMonth: "2026-11",
      today: TODAY,
      reports: [monthly("2026-08", 0)],
      closingBalances: [closing("2026-08", ["5.00"])],
    });
    expect(result.columns[1]).toMatchObject({
      income: null,
      netExpenses: null,
      net: null,
      totalBalance: money("5.00"),
    });
  });

  test("show no Total balance for a month that ended before the first Wallet opened", () => {
    const result = createHalfYearTable({
      selectedMonth: "2026-11",
      today: TODAY,
      reports: [monthly("2026-07", 0)],
      closingBalances: [closing("2026-07", [null, null])],
    });
    expect(result.columns[0].totalBalance).toBeNull();
  });

  test("are empty for a month after Today, even with reads for it", () => {
    const result = createHalfYearTable({
      selectedMonth: "2026-03",
      today: "2026-04-02",
      reports: [monthly("2026-05")],
      closingBalances: [closing("2026-05", ["1.00"])],
    });
    expect(result.columns[4]).toMatchObject({
      income: null,
      netExpenses: null,
      net: null,
      totalBalance: null,
    });
  });
});

describe("selecting a column", () => {
  test("is possible up to the current month, not after it", () => {
    const result = table("2026-03", "2026-04-02");
    expect(result.columns.map((column) => column.selectable)).toEqual([
      true,
      true,
      true,
      true,
      false,
      false,
    ]);
  });

  test("highlights the selected month alone", () => {
    const result = table("2026-09");
    expect(
      result.columns.filter((column) => column.selected).map((c) => c.month),
    ).toEqual(["2026-09"]);
  });
});

describe("the current month's column", () => {
  test.each([
    ["2026-12-01", "to 1st"],
    ["2026-12-02", "to 2nd"],
    ["2026-12-03", "to 3rd"],
    ["2026-12-11", "to 11th"],
    ["2026-12-13", "to 13th"],
    ["2026-12-22", "to 22nd"],
    ["2026-12-31", "to 31st"],
  ])("on %s runs %s", (today, runsTo) => {
    expect(table("2026-12", today).columns[5].runsTo).toBe(runsTo);
  });

  test("is the only one running to Today", () => {
    expect(
      table("2026-12").columns.filter((column) => column.runsTo !== null),
    ).toHaveLength(1);
  });
});

describe("stepping a half-year", () => {
  test("back keeps the selected month's place in the half", () => {
    expect(table("2026-11").previous).toBe("2026-05");
    expect(table("2026-05").previous).toBe("2025-11");
  });

  test("back stops at the calendar's first half-year", () => {
    expect(table("0001-04", "0001-05-01").previous).toBeNull();
    expect(table("0001-08", "0001-09-01").previous).toBe("0001-02");
  });

  test("forward keeps the selected month's place in the half", () => {
    expect(table("2026-02").next).toBe("2026-08");
    expect(table("2025-09").next).toBe("2026-03");
  });

  test("forward into the current half-year selects no month after Today", () => {
    expect(table("2026-05").next).toBe("2026-11");
    expect(table("2026-06", "2026-08-20").next).toBe("2026-08");
  });

  test("forward stops at the current half-year", () => {
    expect(table("2026-07").next).toBeNull();
    expect(table("2026-12").next).toBeNull();
  });
});
