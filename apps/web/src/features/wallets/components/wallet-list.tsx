import { formatCalendarDate } from "@bookkeeping/domain/dates";
import { Link } from "@tanstack/react-router";
import { ChevronRight, Plus, Wallet } from "lucide-react";
import type { components } from "@/core/api/openapi.gen";
import { WalletTile } from "@/features/wallets/components/wallet-tile";
import { WalletsTotal } from "@/features/wallets/components/wallet-total";
import { walletCaption } from "@/features/wallets/wallet-labels";
import { walletMorphName } from "@/features/wallets/wallet-morph";
import { EmptyState } from "@/shared/components/empty-state";
import { Money } from "@/shared/components/money";
import { buttonVariants } from "@/shared/components/ui/button";
import { ARRIVAL_CLASS } from "@/shared/helpers/arrival";
import { cn } from "@/shared/helpers/cn";
import { morphProps } from "@/shared/helpers/morph";
import { openInPlace } from "@/shared/helpers/plain-click";

type WalletSummary = components["schemas"]["Wallet"];
type TotalBalanceSplit = components["schemas"]["TotalBalanceSplit"];

interface EmptyWalletsProps {
  /** Opens New wallet over this screen instead of navigating, from 1024px. */
  onCreateWallet?: (() => void) | null;
}

interface WalletListProps {
  wallets: readonly WalletSummary[];
  balance: Readonly<TotalBalanceSplit>;
  /** The wallet just created, if any; it alone arrives with a rise. */
  createdId?: string;
}

/** A new account holder's first step: create a wallet. */
export function EmptyWallets({ onCreateWallet }: Readonly<EmptyWalletsProps>) {
  return (
    <EmptyState
      icon={Wallet}
      headingId="empty-wallets-heading"
      title="No wallets yet"
      description="Add the cash, bank accounts, and e-wallets you want to track. Each one starts from an opening balance on the date its history begins."
      action={
        <Link
          to="/wallets/new"
          onClick={openInPlace(onCreateWallet)}
          className={buttonVariants({ size: "lg" })}
        >
          <Plus data-icon="inline-start" />
          Create your first wallet
        </Link>
      }
    />
  );
}

/** Below 1024px: the total as a hero, then one card per wallet. */
export function WalletList({
  wallets,
  balance,
  createdId,
}: Readonly<WalletListProps>) {
  if (wallets.length === 0) {
    return <EmptyWallets />;
  }

  return (
    <div className="flex flex-col gap-6 sm:gap-8">
      <WalletsTotal balance={balance} lead="total" />

      <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4" aria-label="Wallets">
        {wallets.map((wallet) => (
          <li
            key={wallet.id}
            data-wallet-row
            // Opening the wallet grows this card into its page's hero card.
            {...morphProps(walletMorphName(wallet.id))}
            className={cn(
              "bg-card shadow-card ease-out-expo relative flex min-h-28 gap-3.5 rounded-2xl p-4 transition-[background-color,scale] duration-150 has-[a:active]:duration-(--press-duration) has-[a:hover]:bg-[color-mix(in_oklch,var(--card),var(--accent)_70%)] motion-safe:has-[a:active]:scale-[0.98] motion-reduce:transition-none sm:p-5",
              wallet.id === createdId && [
                ARRIVAL_CLASS,
                "bg-[color-mix(in_oklch,var(--primary)_7%,var(--card))]",
              ],
            )}
          >
            <WalletTile
              type={wallet.type}
              archived={Boolean(wallet.archivedAt)}
            />
            <div className="flex min-w-0 flex-1 flex-col">
              {/* The whole card opens the wallet; the link's name stays the wallet's. */}
              <Link
                to="/wallets/$walletId"
                params={{ walletId: wallet.id }}
                className="focus-visible:after:ring-ring/45 pr-6 leading-snug font-semibold wrap-break-word outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-[3px]"
              >
                {wallet.name}
              </Link>
              <p className="text-muted-foreground mt-0.5 flex flex-col text-sm">
                <span>{walletCaption(wallet)}</span>
                <span>Opened {formatCalendarDate(wallet.openingDate)}</span>
              </p>
              <Money
                amount={wallet.balance}
                columnAligned
                className="mt-auto pt-3 text-xl leading-snug font-bold"
              />
            </div>
            <ChevronRight
              aria-hidden="true"
              strokeWidth={1.75}
              className="text-muted-foreground absolute top-4 right-3 size-5 sm:top-5 sm:right-4"
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
