import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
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
import { DESKTOP_ENTRY_COLUMN } from "@/shared/components/form/entry-drawer";
import { Skeleton } from "@/shared/components/skeleton";
import { Button, buttonVariants } from "@/shared/components/ui/button";
import { submitFormOnModEnter } from "@/shared/helpers/form-submit";

type Wallet = components["schemas"]["Wallet"];

interface WalletManagementDesktopProps {
  wallet: Wallet;
}

interface WalletManagementBodyProps {
  wallet: Wallet;
  /** The host's way out, pinned beside Save. */
  cancel: React.ReactNode;
  onOpeningCorrected: () => void;
  onDeleted?: () => Promise<void> | void;
  onDirtyChange?: (dirty: boolean) => void;
  hosted?: boolean;
  className?: string;
}

/**
 * Wallet management from 1024px, laid out like the transaction correction
 * form: the Opening correction leads with a pinned Save, and Savings wallet,
 * Archive and Delete sit below behind hairlines and act at once. It assumes no host: the
 * direct-URL card and the entry drawer each bring their own surface.
 */
export function WalletManagementBody({
  wallet,
  cancel,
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
      <footer className="flex shrink-0 items-center justify-end gap-3 border-t px-6 pt-4 pb-6">
        {cancel}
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
          cancel={
            <Link
              {...walletPage}
              className={buttonVariants({ variant: "ghost", size: "lg" })}
            >
              Cancel
            </Link>
          }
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
