import type { components } from "@/core/api/openapi.gen";
import type { SummaryStripItem } from "@/shared/components/summary-strip";
import { pluralize } from "@/shared/helpers/pluralize";

type TransactionListSummary = components["schemas"]["TransactionListSummary"];

export function netExpensesCaption(
  expenseCount: number,
  refundCount: number,
): string {
  const expenses = pluralize(expenseCount, "expense");
  return refundCount > 0
    ? `${expenses} · ${pluralize(refundCount, "refund")}`
    : expenses;
}

/** Formats the filtered Transactions summary into the 3-widget summary strip items. */
export function transactionSummaryItems(
  summary: Readonly<TransactionListSummary> | null,
  total: number,
): [SummaryStripItem, SummaryStripItem, SummaryStripItem] {
  if (summary === null) {
    return [
      { id: "income", label: "Income", amount: null, caption: null },
      { id: "netExpenses", label: "Net expenses", amount: null, caption: null },
      { id: "net", label: "Net", amount: null, caption: null },
    ];
  }

  return [
    {
      id: "income",
      label: "Income",
      amount: summary.income,
      caption: pluralize(summary.incomeCount, ["entry", "entries"]),
    },
    {
      id: "netExpenses",
      label: "Net expenses",
      amount: summary.netExpenses,
      caption: netExpensesCaption(summary.expenseCount, summary.refundCount),
    },
    {
      id: "net",
      label: "Net",
      amount: summary.net,
      caption: pluralize(total, "transaction"),
    },
  ];
}
