import { useNavigate } from "@tanstack/react-router";
import { historyTableSettings } from "@/features/transactions/history-pages";
import type { HistoryFilterValues } from "@/features/transactions/history-schema";

/** Shows the history (or one wallet's history) under these filters, keeping the table's sort and page size. */
export function useShowHistoryFilters(walletId?: string) {
  const navigate = useNavigate();
  return (filters: HistoryFilterValues) => {
    if (walletId) {
      const { walletId: _omitted, ...walletFilters } = filters;
      void navigate({
        to: "/wallets/$walletId",
        params: { walletId },
        search: (previous) => ({
          ...historyTableSettings(previous),
          ...walletFilters,
        }),
      });
      return;
    }
    void navigate({
      to: "/transactions",
      search: (previous) => ({ ...historyTableSettings(previous), ...filters }),
    });
  };
}
