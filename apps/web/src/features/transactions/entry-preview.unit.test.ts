import { describe, expect, test } from "vitest";
import type { PreviewWallet } from "@/features/transactions/entry-preview";
import { entryPreview } from "@/features/transactions/entry-preview";
import type { LinkedExpenseView } from "@/features/transactions/transaction.types";
import type { TransactionFormInput } from "@/features/transactions/transaction-form-schema";

const wallets: PreviewWallet[] = [
  { id: "cash", name: "Cash", balance: 100_000n },
  { id: "bank", name: "Bank", balance: 500_000n },
  { id: "card", name: "Card", balance: -20_000n },
];

const blank: TransactionFormInput = {
  type: "expense",
  currency: "THB",
  walletId: "cash",
  destinationWalletId: "",
  refundOfTransactionId: "",
  categoryId: "groceries",
  amount: "",
  transactionDate: "2026-11-10",
  note: "",
  tagIds: [],
};

const expense: LinkedExpenseView = {
  id: "expense-1",
  amountLabel: "−฿500.00",
  transactionDate: "2026-09-02",
  categoryId: "groceries",
  categoryLabel: "Food › Groceries",
  categoryIconId: "shopping-cart",
  tags: [],
  wallet: { id: "cash", name: "Cash", archived: false },
  refundAllowance: 35_050n,
};

function record(values: Partial<TransactionFormInput>) {
  return entryPreview({
    values: { ...blank, ...values },
    wallets,
  });
}

describe("recording a transaction", () => {
  test("shows its wallet's balance after saving and is never unchanged", () => {
    expect(record({ amount: "120" })).toEqual({
      balances: [{ id: "cash", name: "Cash", now: 100_000n, after: 88_000n }],
      refundAllowance: null,
      unchanged: false,
    });
  });

  test("income adds, and a card may go below zero", () => {
    expect(
      record({ type: "income", walletId: "card", amount: "50" }).balances,
    ).toEqual([{ id: "card", name: "Card", now: -20_000n, after: -15_000n }]);
    expect(record({ walletId: "card", amount: "300" }).balances).toEqual([
      { id: "card", name: "Card", now: -20_000n, after: -50_000n },
    ]);
  });

  test("a transfer previews both Source and Destination wallets", () => {
    const preview = record({
      type: "transfer",
      walletId: "bank",
      destinationWalletId: "cash",
      amount: "500",
    });

    expect(preview.balances).toEqual([
      {
        id: "bank",
        name: "Bank",
        now: 500_000n,
        after: 450_000n,
        role: "from",
      },
      { id: "cash", name: "Cash", now: 100_000n, after: 150_000n, role: "to" },
    ]);
    expect(preview.unchanged).toBe(false);
  });

  test("an incomplete entry has no after balance", () => {
    for (const amount of ["", "abc", "0", "1.234"]) {
      expect(record({ amount }).balances).toEqual([
        { id: "cash", name: "Cash", now: 100_000n, after: null },
      ]);
    }

    expect(record({ walletId: "", amount: "120" }).balances).toEqual([]);

    expect(
      record({ type: "transfer", walletId: "bank", amount: "500" }).balances,
    ).toEqual([
      { id: "bank", name: "Bank", now: 500_000n, after: null, role: "from" },
    ]);
  });
});

describe("correcting a transaction", () => {
  const saved: TransactionFormInput = {
    ...blank,
    amount: "120.00",
    note: "Lunch",
    tagIds: ["a", "b"],
  };

  function correct(values: Partial<TransactionFormInput>) {
    return entryPreview({
      saved,
      values: { ...saved, ...values },
      wallets,
    });
  }

  test("with nothing changed marks unchanged and keeps the balance", () => {
    expect(correct({})).toEqual({
      balances: [{ id: "cash", name: "Cash", now: 100_000n, after: 100_000n }],
      refundAllowance: null,
      unchanged: true,
    });
  });

  test("treats reordered tags, equivalent amount formatting, and trimmed notes as unchanged", () => {
    expect(
      correct({
        amount: "120",
        note: "  Lunch  ",
        tagIds: ["b", "a"],
      }).unchanged,
    ).toBe(true);
  });

  test("marks changed when amount, category, date, note, or tag identity changes", () => {
    expect(correct({ amount: "200" })).toEqual({
      balances: [{ id: "cash", name: "Cash", now: 100_000n, after: 92_000n }],
      refundAllowance: null,
      unchanged: false,
    });
    expect(correct({ categoryId: "food" }).unchanged).toBe(false);
    expect(correct({ transactionDate: "2026-11-11" }).unchanged).toBe(false);
    expect(correct({ note: "" }).unchanged).toBe(false);
    expect(correct({ tagIds: ["a", "c"] }).unchanged).toBe(false);
  });

  test("moved to another wallet shows the wallet it leaves and the one it joins", () => {
    expect(correct({ walletId: "bank" })).toEqual({
      balances: [
        { id: "cash", name: "Cash", now: 100_000n, after: 112_000n },
        { id: "bank", name: "Bank", now: 500_000n, after: 488_000n },
      ],
      refundAllowance: null,
      unchanged: false,
    });
  });

  test("changing destination wallet on a transfer marks changed", () => {
    const savedTransfer: TransactionFormInput = {
      ...blank,
      type: "transfer",
      categoryId: "",
      walletId: "cash",
      destinationWalletId: "bank",
      amount: "100.00",
    };
    expect(
      entryPreview({
        saved: savedTransfer,
        values: { ...savedTransfer, destinationWalletId: "card" },
        wallets,
      }).unchanged,
    ).toBe(false);
  });

  test("with the amount cleared has no after balance and is changed", () => {
    expect(correct({ amount: "" })).toEqual({
      balances: [{ id: "cash", name: "Cash", now: 100_000n, after: null }],
      refundAllowance: null,
      unchanged: false,
    });
  });
});

describe("recording a refund", () => {
  const refund: TransactionFormInput = {
    ...blank,
    type: "refund",
    categoryId: "",
    refundOfTransactionId: "expense-1",
    amount: "350.50",
  };

  test("shows the receiving wallet balance and Refund allowance", () => {
    expect(
      entryPreview({
        linkedExpense: expense,
        values: { ...refund, amount: "100" },
        wallets,
      }),
    ).toEqual({
      balances: [{ id: "cash", name: "Cash", now: 100_000n, after: 110_000n }],
      refundAllowance: { now: 35_050n, after: 25_050n },
      unchanged: false,
    });
  });

  test("an incomplete refund has no after balance or allowance after", () => {
    expect(
      entryPreview({
        linkedExpense: expense,
        values: { ...refund, amount: "", walletId: "" },
        wallets,
      }),
    ).toEqual({
      balances: [],
      refundAllowance: { now: 35_050n, after: null },
      unchanged: false,
    });
  });

  test("more than the allowance has no allowance after", () => {
    expect(
      entryPreview({
        linkedExpense: expense,
        values: { ...refund, amount: "350.51" },
        wallets,
      }).refundAllowance,
    ).toEqual({ now: 35_050n, after: null });
  });

  test("a correction counts the refund's saved amount in the allowance now", () => {
    const saved = { ...refund, amount: "100.00" };
    expect(
      entryPreview({
        saved,
        linkedExpense: expense,
        values: { ...saved, amount: "150" },
        wallets,
      }),
    ).toEqual({
      balances: [{ id: "cash", name: "Cash", now: 100_000n, after: 105_000n }],
      refundAllowance: { now: 25_050n, after: 20_050n },
      unchanged: false,
    });
  });

  test("a refund correction with no changes is unchanged", () => {
    const saved = { ...refund, amount: "100.00" };
    expect(
      entryPreview({
        saved,
        linkedExpense: expense,
        values: { ...saved },
        wallets,
      }),
    ).toEqual({
      balances: [{ id: "cash", name: "Cash", now: 100_000n, after: 100_000n }],
      refundAllowance: { now: 25_050n, after: 25_050n },
      unchanged: true,
    });
  });
});
