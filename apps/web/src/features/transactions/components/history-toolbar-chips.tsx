import type { components } from "@/core/api/openapi.gen";
import { historyFilterChips } from "@/features/transactions/history-chips";
import type { HistoryView } from "@/features/transactions/history-view";
import { useShowHistoryFilters } from "@/features/transactions/hooks/use-show-history-filters";
import { ToolbarFilterChips } from "@/shared/components/toolbar-filter-chips";

interface HistoryToolbarChipsProps {
  walletId?: string;
  wallets?: readonly components["schemas"]["Wallet"][];
  categories: readonly components["schemas"]["Category"][];
  tags: readonly components["schemas"]["TagSummary"][];
  view: Readonly<HistoryView>;
}

/**
 * From 1024px the active filters at the table toolbar's start: 28px chips
 * reading "Wallet TTB", each ✕ lifting just its own filter, and Clear all
 * once there are two.
 */
export function HistoryToolbarChips({
  walletId,
  wallets = [],
  categories,
  tags,
  view,
}: Readonly<HistoryToolbarChipsProps>) {
  const show = useShowHistoryFilters(walletId);
  const chips = historyFilterChips(view, { wallets, categories, tags });

  return (
    <ToolbarFilterChips
      chips={chips}
      invalidDescription="Not a value the history accepts"
      onRemove={show}
      onClearAll={() => show({})}
    />
  );
}
