import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import type { components } from "@/core/api/openapi.gen";
import { useOpenNewWalletDrawer } from "@/features/wallets/components/wallet-drawer";
import {
  WalletHeldAsBadge,
  WalletTypeChip,
} from "@/features/wallets/components/wallet-type-icon";
import { DashboardCard } from "@/shared/components/dashboard-card";
import { sectionLinkClass } from "@/shared/components/list-section";
import { Money } from "@/shared/components/money";
import { tableRowLinkClass } from "@/shared/components/ui/table";
import { cn } from "@/shared/helpers/cn";
import { openInPlace } from "@/shared/helpers/plain-click";
import { pluralize } from "@/shared/helpers/pluralize";

type WalletSummary = components["schemas"]["Wallet"];
type ApiMoney = components["schemas"]["Money"];

interface CompactWalletListProps {
  /** Active wallets to list; the caller filters out archived ones. */
  wallets: readonly WalletSummary[];
  /** Total balance across all wallets (including archived); none without wallets. */
  total: ApiMoney | null;
  /** Number of archived wallets excluded from the list. */
  archivedCount: number;
}

/**
 * Compact wallet list for a 4-column desktop Home card: each active wallet's
 * name, type chip, held-as badge, and exact balance, with Total balance and
 * archived count beneath.
 */
export function CompactWalletList({
  wallets,
  total,
  archivedCount,
}: Readonly<CompactWalletListProps>) {
  const openNewWallet = useOpenNewWalletDrawer();
  return (
    <DashboardCard
      headingId="home-wallets-heading"
      heading="Wallets"
      action={
        <Link to="/wallets" className={sectionLinkClass}>
          All wallets
          <ArrowRight aria-hidden="true" strokeWidth={2} className="size-3.5" />
        </Link>
      }
    >
      {wallets.length === 0 && archivedCount === 0 && (
        <Link
          to="/wallets/new"
          onClick={openInPlace(openNewWallet)}
          className={cn(sectionLinkClass, "self-start")}
        >
          Add your first wallet
          <ArrowRight aria-hidden="true" strokeWidth={2} className="size-3.5" />
        </Link>
      )}
      {wallets.length > 0 && (
        <ul className="divide-border/70 divide-y">
          {wallets.map((wallet) => (
            <li
              key={wallet.id}
              data-wallet-row
              className="has-[a:hover]:bg-accent/70 relative py-2.5 transition-colors duration-150 first:pt-1 last:pb-1 motion-reduce:transition-none"
            >
              <div className="flex items-baseline justify-between gap-3">
                <Link
                  to="/wallets/$walletId"
                  params={{ walletId: wallet.id }}
                  className={cn(
                    tableRowLinkClass,
                    "min-w-0 truncate text-sm font-semibold",
                  )}
                >
                  {wallet.name}
                </Link>
                <Money
                  amount={wallet.balance}
                  className="shrink-0 text-sm font-semibold whitespace-nowrap"
                />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <WalletTypeChip type={wallet.type} />
                <WalletHeldAsBadge savings={wallet.savings} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {(total || archivedCount > 0) && (
        <div className="mt-auto flex flex-col gap-2">
          {total && (
            <div className="border-border/70 flex items-baseline justify-between gap-3 border-t pt-3 text-sm font-semibold">
              <span>Total balance</span>
              <Money amount={total} className="shrink-0 whitespace-nowrap" />
            </div>
          )}
          {archivedCount > 0 && (
            <p className="text-muted-foreground text-xs">
              {pluralize(archivedCount, "archived wallet")} not shown
            </p>
          )}
        </div>
      )}
    </DashboardCard>
  );
}
