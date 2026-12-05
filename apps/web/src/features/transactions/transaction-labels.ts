import type { TransactionType } from "@bookkeeping/domain/transactions";

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  income: "Income",
  expense: "Expense",
  transfer: "Transfer",
  refund: "Refund",
};

/** Whether the type's figures show as outflows with a true minus; only an expense does. */
export function isOutflow(type: TransactionType): boolean {
  return type === "expense";
}
