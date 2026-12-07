import { describe, expect, test } from "vitest";
import {
  createWalletFormSchema,
  hasOpeningChanged,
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
