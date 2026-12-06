import type { ErrorComponentProps } from "@tanstack/react-router";
import { useNavigate } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { LoadError } from "@/core/shell/load-error";
import { Page } from "@/core/shell/page";
import { BackLink, TitleBar } from "@/core/shell/title-bar";
import { captureOriginHref } from "@/features/transactions/capture-origin";
import type { TransactionEntry } from "@/features/transactions/components/transaction-entry-content";
import {
  TransactionEntryContent,
  transactionEntryTitle,
} from "@/features/transactions/components/transaction-entry-content";
import { Skeleton } from "@/shared/components/skeleton";
import { isPlainClick } from "@/shared/helpers/plain-click";
import { TransactionFormDesktop } from "./transaction-form.desktop";

interface OriginBackLinkProps {
  href: string;
}

function OriginBackLink({ href }: Readonly<OriginBackLinkProps>) {
  const navigate = useNavigate();
  return (
    <a
      href={href}
      aria-label="Back to transactions"
      onClick={(event) => {
        if (isPlainClick(event)) {
          event.preventDefault();
          void navigate({ href });
        }
      }}
      className="text-foreground hover:bg-accent focus-visible:ring-ring/45 -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-[3px]"
    >
      <ChevronLeft aria-hidden="true" strokeWidth={1.75} className="size-6" />
    </a>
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
      <OriginBackLink href={captureOriginHref(entry.rowOrigin)} />
    ) : (
      <BackLink
        to="/transactions/$transactionId"
        params={{ transactionId: entry.transactionId }}
        aria-label="Back to transaction"
      />
    );

  return (
    <Page layout="form">
      <TitleBar title={transactionEntryTitle(entry)} back={back} />
      <TransactionEntryContent
        entry={entry}
        formComponent={TransactionFormDesktop}
      />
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
    <Page layout="form" loading>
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
        className="grid grid-cols-[minmax(0,1fr)_20rem] items-start gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]"
      >
        <div className="flex min-w-0 flex-col gap-6">
          <div className="bg-card shadow-card flex flex-col rounded-2xl px-6">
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
          {fixedType && (
            <div className="bg-card shadow-card flex flex-col gap-6 rounded-2xl p-6">
              <Skeleton className="h-5 w-72" />
              <Skeleton className="h-10 w-40" />
            </div>
          )}
        </div>
        <div className="bg-card shadow-card sticky top-24 flex flex-col rounded-2xl">
          <div className="flex flex-col gap-5 p-6">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-12" />
            <Skeleton className="h-24" />
          </div>
          <div className="flex flex-col gap-2 border-t p-6 pt-5">
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
          </div>
        </div>
      </div>
    </Page>
  );
}

interface TransactionEntryDesktopErrorProps {
  reset: ErrorComponentProps["reset"];
}

/** A failed load in the form card's place, so Try again keeps the screen's shape. */
export function TransactionEntryDesktopError({
  reset,
}: Readonly<TransactionEntryDesktopErrorProps>) {
  return (
    <LoadError
      wide
      reset={reset}
      title="This entry could not load"
      message="Try again to load the form. Nothing has been saved, and this address keeps your place."
    />
  );
}
