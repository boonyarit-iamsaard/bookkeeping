import { describe, expect, test } from "vitest";
import { isOutflow } from "@/features/transactions/transaction-labels";

describe("isOutflow", () => {
  test("marks an expense as an outflow", () => {
    expect(isOutflow("expense")).toBe(true);
  });

  test.each(["income", "refund", "transfer"] as const)(
    "leaves %s bare",
    (type) => {
      expect(isOutflow(type)).toBe(false);
    },
  );
});
