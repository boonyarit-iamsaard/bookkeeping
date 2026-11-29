import type { ApiMoney } from "@/core/api/money";
import type { components } from "@/core/api/openapi.gen";
import { walletCountLabel } from "@/features/wallets/wallet-labels";
import type { SummaryStripItem } from "@/shared/components/summary-strip";

type TotalBalanceSplit = components["schemas"]["TotalBalanceSplit"];

const ZERO_THB: ApiMoney = { value: "0.00", currency: "THB" };

/** Formats the account-wide Wallets balance split into the 3-widget summary strip items. */
export function walletSummaryItems(
  balance: Readonly<TotalBalanceSplit>,
): [SummaryStripItem, SummaryStripItem, SummaryStripItem] {
  const total = balance.total ?? ZERO_THB;
  const spendable = balance.spendable ?? total;
  const setAside = balance.setAside ?? ZERO_THB;

  return [
    {
      id: "total",
      label: "Total balance",
      amount: total,
      caption: walletCountLabel(balance.walletCount),
    },
    {
      id: "spendable",
      label: "Spendable",
      amount: spendable,
      caption: `${balance.spendableWalletCount} spendable`,
    },
    {
      id: "setAside",
      label: "Set aside",
      amount: setAside,
      caption: `${balance.savingsWalletCount} savings`,
    },
  ];
}
