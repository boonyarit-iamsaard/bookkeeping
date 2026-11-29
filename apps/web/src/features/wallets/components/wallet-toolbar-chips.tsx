import type {
  WalletFilterValues,
  WalletsView,
} from "@/features/wallets/wallet-filters";
import { walletFilterChips } from "@/features/wallets/wallet-filters";
import { ToolbarFilterChips } from "@/shared/components/toolbar-filter-chips";

interface WalletToolbarChipsProps {
  view: Readonly<WalletsView>;
  onChange: (next: WalletFilterValues) => void;
}

/**
 * Active Wallets filters at the table toolbar's start: 28px chips with
 * individual remove buttons, invalid-value markers, and Clear all from two.
 */
export function WalletToolbarChips({
  view,
  onChange,
}: Readonly<WalletToolbarChipsProps>) {
  const chips = walletFilterChips(view);

  return (
    <ToolbarFilterChips
      chips={chips}
      invalidDescription="Not a value Wallets accepts"
      onRemove={onChange}
      onClearAll={() => onChange({})}
    />
  );
}
