import { formatMoney } from "@bookkeeping/domain/money";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { parseApiMoney } from "@/core/api/money";
import type { components } from "@/core/api/openapi.gen";
import { Page } from "@/core/shell/page";
import { TitleBar } from "@/core/shell/title-bar";
import {
  WalletArchivePanel,
  WalletDeletionPanel,
  WalletManagementBalance,
  WalletManagementNotice,
  WalletOpeningFields,
  WalletSavingsPanel,
} from "@/features/wallets/components/wallet-management-panels";
import { useWalletManagement } from "@/features/wallets/hooks/use-wallet-management";
import type { OpeningBalancePreview } from "@/features/wallets/wallet-form-schema";
import { openingBalancePreview } from "@/features/wallets/wallet-form-schema";
import { DESKTOP_ENTRY_COLUMN } from "@/shared/components/form/entry-drawer";
import { Skeleton } from "@/shared/components/skeleton";
import { Button, buttonVariants } from "@/shared/components/ui/button";
import { cn } from "@/shared/helpers/cn";
import { submitFormOnModEnter } from "@/shared/helpers/form-submit";

type Wallet = components["schemas"]["Wallet"];

interface WalletManagementDesktopProps {
  wallet: Wallet;
}

interface WalletManagementBodyProps {
  wallet: Wallet;
  /** The host's way out, pinned beside Save. */
  renderDismiss: (label: "Close" | "Cancel") => React.ReactNode;
  onOpeningCorrected: () => void;
  onDeleted?: () => Promise<void> | void;
  onDirtyChange?: (dirty: boolean) => void;
  hosted?: boolean;
  className?: string;
}

interface WalletOpeningBalancePreviewProps {
  preview: OpeningBalancePreview;
}

function WalletOpeningBalancePreview({
  preview,
}: Readonly<WalletOpeningBalancePreviewProps>) {
  return (
    <section
      aria-label="Balance after saving"
      className="bg-card flex shrink-0 items-baseline justify-between gap-3 border-t px-6 py-3 text-sm"
    >
      <span className="text-muted-foreground min-w-0 truncate">
        Current balance
      </span>
      <span className="flex flex-wrap items-baseline justify-end font-semibold">
        <span className="text-muted-foreground font-medium">
          <span className="money" translate="no">
            {formatMoney({ amountInMinorUnits: preview.now, currency: "THB" })}
          </span>
        </span>
        <span className="text-muted-foreground px-1"> → </span>
        <span className="money" translate="no">
          {formatMoney({ amountInMinorUnits: preview.after, currency: "THB" })}
        </span>
      </span>
    </section>
  );
}

/**
 * Wallet management from 1024px, laid out like the transaction correction
 * form: the Opening correction leads with a pinned Save, and Savings wallet,
 * Archive and Delete sit below behind hairlines and act at once. It assumes no host: the
 * direct-URL card and the entry drawer each bring their own surface.
 */
export function WalletManagementBody({
  wallet,
  renderDismiss,
  onOpeningCorrected,
  onDeleted,
  onDirtyChange,
  hosted,
  className,
}: Readonly<WalletManagementBodyProps>) {
  const management = useWalletManagement(wallet, {
    onOpeningCorrected,
    onDeleted,
    outcomeScope: "section",
  });
  const { pageOutcome, pending, openingChanged, savingOpening, submitOpening } =
    management;
  useEffect(() => {
    onDirtyChange?.(openingChanged);
  }, [onDirtyChange, openingChanged]);

  const preview = openingBalancePreview({
    draftAmount: management.amount,
    currentOpeningInMinorUnits: parseApiMoney(wallet.openingAmount),
    currentBalanceInMinorUnits: parseApiMoney(wallet.balance),
  });
  const dismissLabel = openingChanged ? "Cancel" : "Close";

  return (
    <form
      aria-label={wallet.name}
      aria-describedby={pageOutcome.error ? "wallet-error" : undefined}
      noValidate
      className={hosted ? "flex min-h-0 flex-1 flex-col" : className}
      onSubmit={(event) => {
        event.preventDefault();
        void submitOpening();
      }}
      onKeyDown={submitFormOnModEnter}
    >
      <div
        className={
          hosted
            ? "min-h-0 flex-1 scrollbar-thin overflow-y-auto px-6"
            : "flex flex-col px-6"
        }
      >
        <WalletManagementBalance wallet={wallet} bare />
        <WalletManagementNotice management={management} />
        <WalletOpeningFields management={management} />
        <WalletSavingsPanel
          management={management}
          savings={wallet.savings}
          bare
        />
        <WalletArchivePanel management={management} bare />
        <WalletDeletionPanel management={management} bare />
      </div>
      {preview && <WalletOpeningBalancePreview preview={preview} />}
      <footer
        className={cn(
          "flex shrink-0 items-center justify-end gap-3 px-6 pb-6",
          preview ? "pt-1" : "border-t pt-4",
        )}
      >
        {renderDismiss(dismissLabel)}
        <Button type="submit" size="lg" disabled={pending || !openingChanged}>
          {savingOpening ? "Saving…" : "Save"}
        </Button>
      </footer>
    </form>
  );
}

/** The direct-URL fallback: the management body in a centered 30rem card. */
export function WalletManagementDesktop({
  wallet,
}: Readonly<WalletManagementDesktopProps>) {
  const navigate = useNavigate();
  const walletPage = {
    to: "/wallets/$walletId",
    params: { walletId: wallet.id },
  } as const;
  return (
    <Page layout="wide">
      <div className={DESKTOP_ENTRY_COLUMN}>
        <TitleBar title={wallet.name} />
        <WalletManagementBody
          wallet={wallet}
          className="bg-card shadow-card flex w-full flex-col overflow-hidden rounded-2xl"
          renderDismiss={(label) => (
            <Link
              {...walletPage}
              className={buttonVariants({ variant: "ghost", size: "lg" })}
            >
              {label}
            </Link>
          )}
          onOpeningCorrected={() =>
            void navigate({ ...walletPage, search: { corrected: 1 } })
          }
        />
      </div>
    </Page>
  );
}

export function WalletManagementDesktopLoading() {
  return (
    <Page layout="wide" loading>
      <div className={DESKTOP_ENTRY_COLUMN}>
        <TitleBar title={<Skeleton className="h-8 w-48" />} />
        <output className="sr-only">Loading your records…</output>
        <div
          aria-hidden="true"
          className="bg-card shadow-card flex flex-col gap-5 rounded-2xl p-6"
        >
          <Skeleton className="h-12 w-56" />
          <Skeleton className="h-12" />
          <Skeleton className="h-10" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      </div>
    </Page>
  );
}
