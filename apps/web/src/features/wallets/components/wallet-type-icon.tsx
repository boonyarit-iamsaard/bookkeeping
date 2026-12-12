import type { WalletType } from "@bookkeeping/domain/wallets";
import type { LucideProps } from "lucide-react";
import { Banknote, Landmark, PiggyBank, Smartphone } from "lucide-react";
import {
  WALLET_TYPE_LABELS,
  walletHeldAsLabel,
} from "@/features/wallets/wallet-labels";

const ICONS: Record<WalletType, React.ComponentType<LucideProps>> = {
  cash: Banknote,
  bank_account: Landmark,
  e_wallet: Smartphone,
};

const WALLET_TYPE_HUES: Record<WalletType, string> = {
  cash: "teal",
  bank_account: "sky",
  e_wallet: "plum",
};

interface WalletTypeIconProps extends LucideProps {
  type: WalletType;
}

/** Decorative: the type is always named in text beside it. */
export function WalletTypeIcon({
  type,
  ...props
}: Readonly<WalletTypeIconProps>) {
  const Icon = ICONS[type];
  return <Icon aria-hidden="true" strokeWidth={1.75} {...props} />;
}

/**
 * Category-hue-tinted pill chip with icon and label for desktop wallet tables.
 */
export function WalletTypeChip({ type }: Readonly<{ type: WalletType }>) {
  return (
    <span
      data-hue={WALLET_TYPE_HUES[type]}
      className="hue-tile -my-0.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap text-[color-mix(in_oklch,var(--hue)_78%,var(--foreground))]"
    >
      <WalletTypeIcon type={type} className="size-3.5 shrink-0" />
      {WALLET_TYPE_LABELS[type]}
    </span>
  );
}

/**
 * Quiet tonal badge for savings wallets; Spendable stays visually blank so
 * only Set aside stands out in desktop tables.
 */
export function WalletHeldAsBadge({ savings }: Readonly<{ savings: boolean }>) {
  if (!savings) {
    return <span className="sr-only">{walletHeldAsLabel({ savings })}</span>;
  }
  return (
    <span className="bg-secondary text-secondary-foreground -my-0.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap">
      <PiggyBank
        aria-hidden="true"
        strokeWidth={1.75}
        className="size-3.5 shrink-0"
      />
      {walletHeldAsLabel({ savings })}
    </span>
  );
}
