import { describe, expect, test } from "vitest";
import {
  createWalletFormSchema,
  hasOpeningChanged,
  openingBalancePreview,
} from "./wallet-form-schema";

const validInput = {
  name: "Savings",
  type: "cash",
  savings: false,
  openingAmount: "0",
  openingDate: "2026-09-13",
};

describe("wallet creation validation", () => {
  test("accepts the Savings wallet marker", () => {
    expect(
      createWalletFormSchema({ today: "2026-09-13" }).parse({
        ...validInput,
        savings: true,
      }).savings,
    ).toBe(true);
  });

  test("rejects future openings until the supplied today advances", () => {
    expect(
      createWalletFormSchema({ today: "2026-09-13" }).safeParse({
        ...validInput,
        openingDate: "2026-09-14",
      }).success,
    ).toBe(false);
    expect(
      createWalletFormSchema({ today: "2026-09-14" }).safeParse({
        ...validInput,
        openingDate: "2026-09-14",
      }).success,
    ).toBe(true);
  });

  test("accepts descriptive names longer than forty characters", () => {
    expect(
      createWalletFormSchema({ today: "2026-09-13" }).safeParse({
        ...validInput,
        name: "Savings for our family holiday and upcoming home renovation",
      }).success,
    ).toBe(true);
  });
});

describe("hasOpeningChanged", () => {
  const base = {
    today: "2026-09-13" as const,
    draftAmount: "500.00",
    draftDate: "2026-09-01",
    currentAmountInMinorUnits: 50000n,
    currentDate: "2026-09-01",
  };

  test("returns false when amount and date match the saved opening values", () => {
    expect(hasOpeningChanged(base)).toBe(false);
  });

  test("returns false for equivalent amount formatting such as 500 vs 500.00", () => {
    expect(hasOpeningChanged({ ...base, draftAmount: "500" })).toBe(false);
  });

  test("returns true when the amount or date differs", () => {
    expect(hasOpeningChanged({ ...base, draftAmount: "500.01" })).toBe(true);
    expect(hasOpeningChanged({ ...base, draftDate: "2026-09-02" })).toBe(true);
  });

  test("returns true when the draft amount or date is invalid so Save can explain it", () => {
    expect(hasOpeningChanged({ ...base, draftAmount: "" })).toBe(true);
    expect(hasOpeningChanged({ ...base, draftAmount: "abc" })).toBe(true);
    expect(hasOpeningChanged({ ...base, draftDate: "2026-09-14" })).toBe(true);
  });
});

describe("openingBalancePreview", () => {
  test("returns null when the draft opening amount matches the current opening amount", () => {
    expect(
      openingBalancePreview({
        draftAmount: "500.00",
        currentOpeningInMinorUnits: 50000n,
        currentBalanceInMinorUnits: 75000n,
      }),
    ).toBeNull();
    expect(
      openingBalancePreview({
        draftAmount: "500",
        currentOpeningInMinorUnits: 50000n,
        currentBalanceInMinorUnits: 75000n,
      }),
    ).toBeNull();
  });

  test("returns null when the draft amount is empty or unparseable", () => {
    for (const draftAmount of ["", "abc", "1.234", "99999999999999999999"]) {
      expect(
        openingBalancePreview({
          draftAmount,
          currentOpeningInMinorUnits: 50000n,
          currentBalanceInMinorUnits: 75000n,
        }),
      ).toBeNull();
    }
  });

  test("shifts the current balance by the opening delta when transactions exist", () => {
    expect(
      openingBalancePreview({
        draftAmount: "650.25",
        currentOpeningInMinorUnits: 50000n,
        currentBalanceInMinorUnits: 75000n,
      }),
    ).toEqual({
      now: 75000n,
      after: 90025n,
    });

    expect(
      openingBalancePreview({
        draftAmount: "300",
        currentOpeningInMinorUnits: 50000n,
        currentBalanceInMinorUnits: 75000n,
      }),
    ).toEqual({
      now: 75000n,
      after: 55000n,
    });
  });

  test("handles negative current balances, positive-to-negative, and negative draft openings", () => {
    expect(
      openingBalancePreview({
        draftAmount: "100.00",
        currentOpeningInMinorUnits: 50000n,
        currentBalanceInMinorUnits: 25000n,
      }),
    ).toEqual({
      now: 25000n,
      after: -15000n,
    });

    expect(
      openingBalancePreview({
        draftAmount: "650.00",
        currentOpeningInMinorUnits: 50000n,
        currentBalanceInMinorUnits: -20000n,
      }),
    ).toEqual({
      now: -20000n,
      after: -5000n,
    });

    expect(
      openingBalancePreview({
        draftAmount: "800.00",
        currentOpeningInMinorUnits: 50000n,
        currentBalanceInMinorUnits: -20000n,
      }),
    ).toEqual({
      now: -20000n,
      after: 10000n,
    });

    expect(
      openingBalancePreview({
        draftAmount: "-100.00",
        currentOpeningInMinorUnits: 50000n,
        currentBalanceInMinorUnits: 50000n,
      }),
    ).toEqual({
      now: 50000n,
      after: -10000n,
    });
  });
});
