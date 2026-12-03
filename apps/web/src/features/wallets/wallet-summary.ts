import type { ApiMoney } from "@/core/api/money";
import type { components } from "@/core/api/openapi.gen";
import { netExpensesCaption } from "@/features/transactions/transaction-summary";
import {
  WALLET_TYPE_LABELS,
  walletCountLabel,
} from "@/features/wallets/wallet-labels";
import type { SummaryStripItem } from "@/shared/components/summary-strip";
import { pluralize } from "@/shared/helpers/pluralize";

type TotalBalanceSplit = components["schemas"]["TotalBalanceSplit"];
type Wallet = components["schemas"]["Wallet"];
type TransactionListSummary = components["schemas"]["TransactionListSummary"];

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

function walletDetailCaption(wallet: Readonly<Wallet>): string {
  return `${WALLET_TYPE_LABELS[wallet.type]} · ${wallet.savings ? "Savings" : "Spendable"}${wallet.archivedAt ? " · Archived" : ""}`;
}

/**
 * Formats a single Wallet's detail summary strip: live Current balance with
 * wallet metadata, plus filter-scoped Income and Net expenses (or `null` when
 * filters are invalid).
 */
export function walletDetailSummaryItems(
  wallet: Readonly<Wallet>,
  summary: Readonly<TransactionListSummary> | null,
): [SummaryStripItem, SummaryStripItem, SummaryStripItem] {
  return [
    {
      id: "balance",
      label: "Current balance",
      amount: wallet.balance,
      caption: walletDetailCaption(wallet),
    },
    {
      id: "income",
      label: "Income",
      amount: summary ? summary.income : null,
      caption: summary
        ? pluralize(summary.incomeCount, ["entry", "entries"])
        : null,
    },
    {
      id: "netExpenses",
      label: "Net expenses",
      amount: summary ? summary.netExpenses : null,
      caption: summary
        ? netExpensesCaption(summary.expenseCount, summary.refundCount)
        : null,
    },
  ];
}
