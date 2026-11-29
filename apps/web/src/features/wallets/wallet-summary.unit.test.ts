import { describe, expect, it } from "vitest";
import { walletSummaryItems } from "@/features/wallets/wallet-summary";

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
