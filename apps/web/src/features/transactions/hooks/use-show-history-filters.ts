import { useNavigate } from "@tanstack/react-router";
import { historyTableSettings } from "@/features/transactions/history-pages";
import type { HistoryFilterValues } from "@/features/transactions/history-schema";
import { filterValues } from "@/features/transactions/history-view";

/**
 * The filters to show: as they are, or worked out from the filters the router
 * holds when the navigation runs, which include one still loading.
 */
type FiltersChange =
  | HistoryFilterValues
  | ((current: Readonly<HistoryFilterValues>) => HistoryFilterValues);

/**
 * Shows the history (or one wallet's history) under these filters, keeping the
 * table's sort and page size. A change computed from the rendered values would
 * lose a pick made before the last navigation settled; pass a function to build
 * on the latest address instead.
 */
export function useShowHistoryFilters(walletId?: string) {
  const navigate = useNavigate();
  return (change: FiltersChange) => {
    const filtersFrom = (previous: Parameters<typeof filterValues>[0]) =>
      typeof change === "function" ? change(filterValues(previous)) : change;
    if (walletId) {
      void navigate({
        to: "/wallets/$walletId",
        params: { walletId },
        search: (previous) => {
          const { walletId: _omitted, ...walletFilters } =
            filtersFrom(previous);
          return { ...historyTableSettings(previous), ...walletFilters };
        },
      });
      return;
    }
    void navigate({
      to: "/transactions",
      search: (previous) => ({
        ...historyTableSettings(previous),
        ...filtersFrom(previous),
      }),
    });
  };
}
