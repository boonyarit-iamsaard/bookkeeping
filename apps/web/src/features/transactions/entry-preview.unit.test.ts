import { describe, expect, test } from "vitest";
import type { PreviewWallet } from "@/features/transactions/entry-preview";
import { entryPreview } from "@/features/transactions/entry-preview";
import type {
  CategoryOption,
  LinkedExpenseView,
} from "@/features/transactions/transaction.types";
import type { TransactionFormInput } from "@/features/transactions/transaction-form-schema";

const wallets: PreviewWallet[] = [
  { id: "cash", name: "Cash", balance: 100_000n },
  { id: "bank", name: "Bank", balance: 500_000n },
  { id: "card", name: "Card", balance: -20_000n },
];

const categories: CategoryOption[] = [
  {
    id: "food",
    kind: "expense",
    parentId: null,
    name: "Food",
    iconId: "utensils",
    isProtected: false,
  },
  {
    id: "groceries",
    kind: "expense",
    parentId: "food",
    name: "Groceries",
    iconId: "shopping-cart",
    isProtected: false,
  },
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
    categories,
  });
}

describe("recording a transaction", () => {
  test("echoes the entry and shows its wallet's balance after saving", () => {
    expect(record({ amount: "120" })).toEqual({
      rows: [
        { key: "type", label: "Type", value: "Expense", kind: "text" },
        { key: "amount", label: "Amount", value: "฿120.00", kind: "money" },
        { key: "wallet", label: "Wallet", value: "Cash", kind: "text" },
        {
          key: "category",
          label: "Category",
          value: "Food › Groceries",
          kind: "text",
        },
        { key: "date", label: "Date", value: "10 Nov 2026", kind: "text" },
      ],
      balances: [{ id: "cash", name: "Cash", now: 100_000n, after: 88_000n }],
      refundAllowance: null,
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

  test("a transfer shows its Source and Destination wallets, and no category", () => {
    const preview = record({
      type: "transfer",
      walletId: "bank",
      destinationWalletId: "cash",
      amount: "500",
    });

    expect(preview.rows.map((row) => [row.label, row.value])).toEqual([
      ["Type", "Transfer"],
      ["Amount", "฿500.00"],
      ["From", "Bank"],
      ["To", "Cash"],
      ["Date", "10 Nov 2026"],
    ]);
    expect(preview.balances).toEqual([
      { id: "bank", name: "Bank", now: 500_000n, after: 450_000n },
      { id: "cash", name: "Cash", now: 100_000n, after: 150_000n },
    ]);
  });

  test("an incomplete entry has no after balance and shows — for what is missing", () => {
    for (const amount of ["", "abc", "0", "1.234"]) {
      expect(record({ amount }).balances).toEqual([
        { id: "cash", name: "Cash", now: 100_000n, after: null },
      ]);
    }
    expect(record({ amount: "" }).rows[1]).toEqual({
      key: "amount",
      label: "Amount",
      value: "—",
      kind: "money",
    });

    const noWallet = record({ walletId: "", amount: "120" });
    expect(noWallet.balances).toEqual([]);
    expect(noWallet.rows[2]).toEqual({
      key: "wallet",
      label: "Wallet",
      value: "—",
      kind: "text",
    });

    expect(
      record({ type: "transfer", walletId: "bank", amount: "500" }).balances,
    ).toEqual([{ id: "bank", name: "Bank", now: 500_000n, after: null }]);
  });
});

describe("correcting a transaction", () => {
  const saved: TransactionFormInput = {
    ...blank,
    amount: "120.00",
    note: "Lunch",
  };

  function correct(values: Partial<TransactionFormInput>) {
    return entryPreview({
      saved,
      values: { ...saved, ...values },
      wallets,
      categories,
    });
  }

  test("with nothing changed lists no changes and keeps the balance", () => {
    expect(correct({})).toEqual({
      rows: [],
      balances: [{ id: "cash", name: "Cash", now: 100_000n, after: 100_000n }],
      refundAllowance: null,
    });
  });

  test("lists only changed values and reverses the current movement first", () => {
    expect(correct({ amount: "200", note: "" })).toEqual({
      rows: [
        {
          key: "amount",
          label: "Amount",
          was: "฿120.00",
          value: "฿200.00",
          kind: "money",
        },
        { key: "note", label: "Note", was: "Lunch", value: "—", kind: "text" },
      ],
      balances: [{ id: "cash", name: "Cash", now: 100_000n, after: 92_000n }],
      refundAllowance: null,
    });
  });

  test("moved to another wallet shows the wallet it leaves and the one it joins", () => {
    expect(correct({ walletId: "bank", tagIds: ["a", "b"] })).toEqual({
      rows: [
        {
          key: "wallet",
          label: "Wallet",
          was: "Cash",
          value: "Bank",
          kind: "text",
        },
        { key: "tags", label: "Tags", was: "—", value: "2 tags", kind: "text" },
      ],
      balances: [
        { id: "cash", name: "Cash", now: 100_000n, after: 112_000n },
        { id: "bank", name: "Bank", now: 500_000n, after: 488_000n },
      ],
      refundAllowance: null,
    });
  });

  test("swapping tags at the same count is a change", () => {
    const tagged = { ...saved, tagIds: ["a", "b"] };
    const preview = (tagIds: string[]) =>
      entryPreview({
        saved: tagged,
        values: { ...tagged, tagIds },
        wallets,
        categories,
      }).rows;

    expect(preview(["a", "c"])).toEqual([
      {
        key: "tags",
        label: "Tags",
        was: "2 tags",
        value: "2 tags",
        kind: "text",
      },
    ]);
    expect(preview(["b", "a"])).toEqual([]);
  });

  test("with the amount cleared has no after balance", () => {
    expect(correct({ amount: "" }).balances).toEqual([
      { id: "cash", name: "Cash", now: 100_000n, after: null },
    ]);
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

  test("shows the original expense, the refund's own inputs, Refund allowance, and the receiving wallet", () => {
    expect(
      entryPreview({
        linkedExpense: expense,
        values: { ...refund, amount: "100" },
        wallets,
        categories,
      }),
    ).toEqual({
      rows: [
        {
          key: "expense",
          label: "Original expense",
          // A word joiner keeps the sign on the figure's line.
          value: "Food › Groceries · −⁠฿500.00",
          kind: "text",
        },
        {
          key: "spentOn",
          label: "Spent on",
          value: "2 Sep 2026",
          kind: "text",
        },
        {
          key: "amount",
          label: "Refund amount",
          value: "฿100.00",
          kind: "money",
        },
        { key: "wallet", label: "Received in", value: "Cash", kind: "text" },
        { key: "date", label: "Date", value: "10 Nov 2026", kind: "text" },
      ],
      balances: [{ id: "cash", name: "Cash", now: 100_000n, after: 110_000n }],
      refundAllowance: { now: 35_050n, after: 25_050n },
    });
  });

  test("an incomplete refund shows — for missing amount and receiving wallet", () => {
    const preview = entryPreview({
      linkedExpense: expense,
      values: { ...refund, amount: "", walletId: "" },
      wallets,
      categories,
    });
    expect(preview.rows.slice(2)).toEqual([
      { key: "amount", label: "Refund amount", value: "—", kind: "money" },
      { key: "wallet", label: "Received in", value: "—", kind: "text" },
      { key: "date", label: "Date", value: "10 Nov 2026", kind: "text" },
    ]);
  });

  test("more than the allowance has no allowance after", () => {
    expect(
      entryPreview({
        linkedExpense: expense,
        values: { ...refund, amount: "350.51" },
        wallets,
        categories,
      }).refundAllowance,
    ).toEqual({ now: 35_050n, after: null });
  });

  test("a correction counts the refund's saved amount in the allowance now", () => {
    const saved = { ...refund, amount: "100.00" };
    const preview = entryPreview({
      saved,
      linkedExpense: expense,
      values: { ...saved, amount: "150" },
      wallets,
      categories,
    });

    expect(preview.refundAllowance).toEqual({ now: 25_050n, after: 20_050n });
    expect(preview.rows).toEqual([
      {
        key: "amount",
        label: "Amount",
        was: "฿100.00",
        value: "฿150.00",
        kind: "money",
      },
    ]);
    expect(preview.balances).toEqual([
      { id: "cash", name: "Cash", now: 100_000n, after: 105_000n },
    ]);
  });
});
