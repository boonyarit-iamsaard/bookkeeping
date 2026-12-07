import type { ErrorComponentProps } from "@tanstack/react-router";
import { useNavigate } from "@tanstack/react-router";
import { LoadError } from "@/core/shell/load-error";
import { Page } from "@/core/shell/page";
import { BackAnchor, BackLink, TitleBar } from "@/core/shell/title-bar";
import { captureOriginHref } from "@/features/transactions/capture-origin";
import type { TransactionEntry } from "@/features/transactions/components/transaction-entry-content";
import {
  TransactionEntryContent,
  transactionEntryTitle,
} from "@/features/transactions/components/transaction-entry-content";
import { Skeleton } from "@/shared/components/skeleton";
import { isPlainClick } from "@/shared/helpers/plain-click";
import {
  DESKTOP_ENTRY_COLUMN,
  TransactionFormDesktop,
} from "./transaction-form.desktop";

interface OriginBackLinkProps {
  href: string;
  "aria-label": string;
}

function OriginBackLink({
  href,
  "aria-label": ariaLabel,
}: Readonly<OriginBackLinkProps>) {
  const navigate = useNavigate();
  return (
    <BackAnchor
      href={href}
      aria-label={ariaLabel}
      onClick={(event) => {
        if (isPlainClick(event)) {
          event.preventDefault();
          void navigate({ href });
        }
      }}
    />
  );
}

interface TransactionEntryDesktopProps {
  entry: TransactionEntry;
}

export function TransactionEntryDesktop({
  entry,
}: Readonly<TransactionEntryDesktopProps>) {
  const back =
    entry.kind === "record" ? undefined : entry.rowOrigin ? (
      <OriginBackLink
        href={captureOriginHref(entry.rowOrigin)}
        aria-label={
          entry.rowOrigin.pathname === "/"
            ? "Back to home"
            : entry.rowOrigin.pathname.startsWith("/wallets/")
              ? "Back to wallet"
              : "Back to transactions"
        }
      />
    ) : (
      // Desktop has no detail screen to return to (ADR 0020).
      <BackLink to="/transactions" aria-label="Back to transactions" />
    );

  return (
    <Page layout="wide">
      <div className={DESKTOP_ENTRY_COLUMN}>
        <TitleBar title={transactionEntryTitle(entry)} back={back} />
        <TransactionEntryContent
          entry={entry}
          formComponent={TransactionFormDesktop}
        />
      </div>
    </Page>
  );
}

interface TransactionEntryDesktopLoadingProps {
  title: string;
  fixedType?: boolean;
}

export function TransactionEntryDesktopLoading({
  title,
  fixedType,
}: Readonly<TransactionEntryDesktopLoadingProps>) {
  return (
    <Page layout="wide" loading>
      <div className={DESKTOP_ENTRY_COLUMN}>
        <TitleBar
          title={title}
          back={
            fixedType && (
              <Skeleton
                aria-hidden="true"
                className="-ml-2 size-11 rounded-full"
              />
            )
          }
        />
        <output className="sr-only">Loading entry form…</output>
        <div
          aria-hidden="true"
          className="bg-card shadow-card flex w-full flex-col overflow-hidden rounded-2xl"
        >
          <div className="flex flex-col px-6">
            {fixedType && (
              <div className="border-b py-4">
                <Skeleton className="h-5 w-full" />
              </div>
            )}
            {["h-44", "h-28", "h-36"].map((height) => (
              <div
                key={height}
                className="flex flex-col gap-4 border-t py-5 first:border-t-0"
              >
                <Skeleton className="h-5 w-40" />
                <Skeleton className={height} />
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-4 border-t px-6 py-4">
            <Skeleton className="h-9 w-full" />
            <div className="flex justify-end gap-2">
              <Skeleton className="h-10 w-20" />
              <Skeleton className="h-10 w-20" />
            </div>
          </div>
        </div>
      </div>
    </Page>
  );
}

interface TransactionEntryDesktopErrorProps {
  reset: ErrorComponentProps["reset"];
}

/** A failed load, centred like every screen's Load Error. */
export function TransactionEntryDesktopError({
  reset,
}: Readonly<TransactionEntryDesktopErrorProps>) {
  return (
    <LoadError
      reset={reset}
      title="This entry could not load"
      message="Try again to load the form. Nothing has been saved, and this address keeps your place."
    />
  );
}
