import { describe, expect, it } from "vitest";
import type { components } from "@/core/api/openapi.gen";
import {
  walletDetailSummaryItems,
  walletSummaryItems,
} from "@/features/wallets/wallet-summary";

type Wallet = components["schemas"]["Wallet"];

function makeWallet(overrides: Partial<Wallet> = {}): Wallet {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    name: "Cash",
    type: "cash",
    savings: false,
    currency: "THB",
    openingAmount: { value: "1000.00", currency: "THB" },
    openingDate: "2026-09-01",
    balance: { value: "1420.00", currency: "THB" },
    archivedAt: null,
    ...overrides,
  };
}

describe("walletSummaryItems", () => {
  it("formats account-wide totals and counts when spendable and savings wallets exist", () => {
    const items = walletSummaryItems({
      total: { value: "850.00", currency: "THB" },
      spendable: { value: "350.00", currency: "THB" },
      setAside: { value: "500.00", currency: "THB" },
      walletCount: 3,
      spendableWalletCount: 2,
      savingsWalletCount: 1,
    });

    expect(items).toEqual([
      {
        id: "total",
        label: "Total balance",
        amount: { value: "850.00", currency: "THB" },
        caption: "3 wallets",
      },
      {
        id: "spendable",
        label: "Spendable",
        amount: { value: "350.00", currency: "THB" },
        caption: "2 spendable",
      },
      {
        id: "setAside",
        label: "Set aside",
        amount: { value: "500.00", currency: "THB" },
        caption: "1 savings",
      },
    ]);
  });

  it("shows ฿0.00 and 0 savings on Set aside when no savings wallets exist", () => {
    const items = walletSummaryItems({
      total: { value: "1050.00", currency: "THB" },
      spendable: null,
      setAside: null,
      walletCount: 2,
      spendableWalletCount: 2,
      savingsWalletCount: 0,
    });

    expect(items).toEqual([
      {
        id: "total",
        label: "Total balance",
        amount: { value: "1050.00", currency: "THB" },
        caption: "2 wallets",
      },
      {
        id: "spendable",
        label: "Spendable",
        amount: { value: "1050.00", currency: "THB" },
        caption: "2 spendable",
      },
      {
        id: "setAside",
        label: "Set aside",
        amount: { value: "0.00", currency: "THB" },
        caption: "0 savings",
      },
    ]);
  });

  it("uses singular wallet label when there is 1 wallet", () => {
    const items = walletSummaryItems({
      total: { value: "100.00", currency: "THB" },
      spendable: null,
      setAside: null,
      walletCount: 1,
      spendableWalletCount: 1,
      savingsWalletCount: 0,
    });

    expect(items[0]?.caption).toBe("1 wallet");
    expect(items[1]?.caption).toBe("1 spendable");
    expect(items[2]?.caption).toBe("0 savings");
  });
});

describe("walletDetailSummaryItems", () => {
  it("formats live Current balance and filter-scoped Income and Net expenses", () => {
    const items = walletDetailSummaryItems(makeWallet(), {
      income: { value: "500.00", currency: "THB" },
      incomeCount: 1,
      netExpenses: { value: "80.00", currency: "THB" },
      expenseCount: 2,
      refundCount: 1,
      net: { value: "420.00", currency: "THB" },
    });

    expect(items).toEqual([
      {
        id: "balance",
        label: "Current balance",
        amount: { value: "1420.00", currency: "THB" },
        caption: "Cash · Spendable",
      },
      {
        id: "income",
        label: "Income",
        amount: { value: "500.00", currency: "THB" },
        caption: "1 entry",
      },
      {
        id: "netExpenses",
        label: "Net expenses",
        amount: { value: "80.00", currency: "THB" },
        caption: "2 expenses · 1 refund",
      },
    ]);
  });

  it("formats Savings and Archived markers and zero counts", () => {
    const items = walletDetailSummaryItems(
      makeWallet({
        type: "bank_account",
        savings: true,
        archivedAt: "2026-10-01T00:00:00.000Z",
      }),
      {
        income: { value: "0.00", currency: "THB" },
        incomeCount: 0,
        netExpenses: { value: "0.00", currency: "THB" },
        expenseCount: 0,
        refundCount: 0,
        net: { value: "0.00", currency: "THB" },
      },
    );

    expect(items).toEqual([
      {
        id: "balance",
        label: "Current balance",
        amount: { value: "1420.00", currency: "THB" },
        caption: "Bank account · Savings · Archived",
      },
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
    ]);
  });

  it("keeps Current balance live and shows null placeholders when summary is null", () => {
    const items = walletDetailSummaryItems(
      makeWallet({
        type: "e_wallet",
        balance: { value: "-50.00", currency: "THB" },
      }),
      null,
    );

    expect(items).toEqual([
      {
        id: "balance",
        label: "Current balance",
        amount: { value: "-50.00", currency: "THB" },
        caption: "E-wallet · Spendable",
      },
      {
        id: "income",
        label: "Income",
        amount: null,
        caption: null,
      },
      {
        id: "netExpenses",
        label: "Net expenses",
        amount: null,
        caption: null,
      },
    ]);
  });
});
