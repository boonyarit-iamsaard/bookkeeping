import type { ErrorComponentProps } from "@tanstack/react-router";
import { LoadError } from "@/core/shell/load-error";
import { Page } from "@/core/shell/page";
import { BackLink, TitleBar } from "@/core/shell/title-bar";
import type { TransactionEntry } from "@/features/transactions/components/transaction-entry-content";
import {
  TransactionEntryContent,
  transactionEntryTitle,
} from "@/features/transactions/components/transaction-entry-content";
import { Skeleton } from "@/shared/components/skeleton";
import { TransactionFormDesktop } from "./transaction-form.desktop";

interface TransactionEntryDesktopProps {
  entry: TransactionEntry;
}

export function TransactionEntryDesktop({
  entry,
}: Readonly<TransactionEntryDesktopProps>) {
  return (
    <Page layout="wide">
      <TitleBar
        title={transactionEntryTitle(entry)}
        back={
          entry.kind !== "record" && (
            <BackLink
              to="/transactions/$transactionId"
              params={{ transactionId: entry.transactionId }}
              aria-label="Back to transaction"
            />
          )
        }
      />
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
    <Page layout="wide" loading>
      <TitleBar title={title} />
      <output className="sr-only">Loading entry form…</output>
      <div aria-hidden="true" className="grid grid-cols-12 items-start gap-8">
        <div className="bg-card shadow-card col-span-7 flex flex-col rounded-2xl px-6">
          {[fixedType ? "h-6" : "h-10", "h-44", "h-28", "h-36"].map(
            (height) => (
              <div
                key={height}
                className="flex flex-col gap-4 border-t py-6 first:border-t-0"
              >
                <Skeleton className="h-5 w-40" />
                <Skeleton className={height} />
              </div>
            ),
          )}
        </div>
        <div className="bg-card shadow-card col-span-5 flex flex-col gap-6 rounded-2xl p-6">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-12" />
          <Skeleton className="h-24" />
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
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
