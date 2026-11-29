import { describe, expect, test } from "vitest";
import type { components } from "@/core/api/openapi.gen";
import {
  linkedExpenseView,
  refundAllowanceLabel,
} from "@/features/transactions/linked-expense";

const expense: components["schemas"]["Transaction"] = {
  id: "expense-1",
  type: "expense",
  amount: { value: "500.00", currency: "THB" },
  transactionDate: "2026-09-02",
  note: "",
  recordedAt: "2026-09-02T05:00:00Z",
  wallet: { id: "wallet-1", name: "Cash", type: "cash", archived: false },
  destinationWallet: null,
  category: {
    id: "category-1",
    name: "Groceries",
    iconId: "shopping-cart",
    parentName: "Food & Drink",
  },
  refundOf: null,
  tags: [],
};

const refunds: components["schemas"]["TransactionRefunds"] = {
  refunds: [
    {
      id: "refund-1",
      amount: { value: "100.00", currency: "THB" },
      transactionDate: "2026-09-03",
      wallet: { id: "wallet-1", name: "Cash", type: "cash", archived: false },
    },
  ],
  refundedTotal: { value: "100.00", currency: "THB" },
  refundAllowance: { value: "400.00", currency: "THB" },
};

describe("linkedExpenseView", () => {
  test("shows the API allowance for a new refund", () => {
    expect(linkedExpenseView({ expense, refunds })).toEqual({
      id: "expense-1",
      amountLabel: "(฿500.00)",
      amountSpokenLabel: "−฿500.00",
      transactionDate: "2026-09-02",
      categoryId: "category-1",
      categoryLabel: "Food & Drink › Groceries",
      categoryIconId: "shopping-cart",
      tags: [],
      wallet: { id: "wallet-1", name: "Cash", archived: false },
      refundAllowance: 40_000n,
    });
  });

  test("reads the allowance for display", () => {
    expect(refundAllowanceLabel({ refundAllowance: 40_000n })).toBe("฿400.00");
  });
});
