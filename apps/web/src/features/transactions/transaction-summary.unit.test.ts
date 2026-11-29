import { describe, expect, it } from "vitest";
import { transactionSummaryItems } from "@/features/transactions/transaction-summary";

describe("transactionSummaryItems", () => {
  it("formats income, net expenses with refunds, and net with total matching count", () => {
    const items = transactionSummaryItems(
      {
        income: { value: "5000.00", currency: "THB" },
        netExpenses: { value: "1200.50", currency: "THB" },
        net: { value: "3799.50", currency: "THB" },
        incomeCount: 2,
        expenseCount: 3,
        refundCount: 1,
      },
      7,
    );

    expect(items).toEqual([
      {
        id: "income",
        label: "Income",
        amount: { value: "5000.00", currency: "THB" },
        caption: "2 entries",
      },
      {
        id: "netExpenses",
        label: "Net expenses",
        amount: { value: "1200.50", currency: "THB" },
        caption: "3 expenses · 1 refund",
      },
      {
        id: "net",
        label: "Net",
        amount: { value: "3799.50", currency: "THB" },
        caption: "7 transactions",
      },
    ]);
  });

  it("uses singular nouns for 1 and omits refunds when refundCount is zero", () => {
    const items = transactionSummaryItems(
      {
        income: { value: "100.00", currency: "THB" },
        netExpenses: { value: "40.00", currency: "THB" },
        net: { value: "60.00", currency: "THB" },
        incomeCount: 1,
        expenseCount: 1,
        refundCount: 0,
      },
      1,
    );

    expect(items[0]?.caption).toBe("1 entry");
    expect(items[1]?.caption).toBe("1 expense");
    expect(items[2]?.caption).toBe("1 transaction");
  });

  it("formats zero amounts and counts for filtered-empty or transfer-only sets", () => {
    const items = transactionSummaryItems(
      {
        income: { value: "0.00", currency: "THB" },
        netExpenses: { value: "0.00", currency: "THB" },
        net: { value: "0.00", currency: "THB" },
        incomeCount: 0,
        expenseCount: 0,
        refundCount: 0,
      },
      0,
    );

    expect(items).toEqual([
      {
        id: "income",
        label: "Income",
        amount: { value: "0.00", currency: "THB" },
        caption: "0 entries",
      },
      {
        id: "netExpenses",
        label: "Net expenses",
        amount: { value: "0.00", currency: "THB" },
        caption: "0 expenses",
      },
      {
        id: "net",
        label: "Net",
        amount: { value: "0.00", currency: "THB" },
        caption: "0 transactions",
      },
    ]);
  });

  it("returns null amounts and captions when summary is null for invalid filters", () => {
    const items = transactionSummaryItems(null, 0);

    expect(items).toEqual([
      { id: "income", label: "Income", amount: null, caption: null },
      {
        id: "netExpenses",
        label: "Net expenses",
        amount: null,
        caption: null,
      },
      { id: "net", label: "Net", amount: null, caption: null },
    ]);
  });
});
