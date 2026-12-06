import { formatCalendarDate } from "@bookkeeping/domain/dates";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { components } from "@/core/api/openapi.gen";
import { transactionQueries } from "@/core/api/queries";
import { Page } from "@/core/shell/page";
import { BackLink, TitleBar } from "@/core/shell/title-bar";
import {
  ENTRY_CARD_CLASS,
  ENTRY_GRID_CLASS,
  ENTRY_RAIL_CLASS,
  EntryRail,
  EntrySection,
} from "@/features/transactions/components/entry-layout";
import {
  CategoryValue,
  NoteValue,
  RefundOfLink,
  TagsValue,
  TransactionAmount,
  WalletValue,
  walletTerm,
} from "@/features/transactions/components/transaction-detail";
import { ExpenseRefundsSection } from "@/features/transactions/components/transaction-detail-actions";
import { RefundedNote } from "@/features/transactions/components/transaction-form-actions";
import { editableTransaction } from "@/features/transactions/editable-transaction";
import { TRANSACTION_TYPE_LABELS } from "@/features/transactions/transaction-labels";
import { Money } from "@/shared/components/money";
import { HeroSkeleton, Skeleton } from "@/shared/components/skeleton";
import { buttonVariants } from "@/shared/components/ui/button";
import { cn } from "@/shared/helpers/cn";

type ApiTransaction = components["schemas"]["Transaction"];

interface TransactionDetailDesktopProps {
  transaction: ApiTransaction;
}

interface ReadFieldProps {
  label: string;
  children: React.ReactNode;
}

/** One field as the edit screen labels it, its value as static text. */
function ReadField({ label, children }: Readonly<ReadFieldProps>) {
  return (
    <dl className="flex flex-col gap-2">
      <dt className="text-sm leading-snug font-semibold">{label}</dt>
      <dd className="min-w-0 wrap-break-word">{children}</dd>
    </dl>
  );
}

/** The edit screen's fixed Type strip, with a refund's link to its expense. */
function TypeStrip({ transaction }: Readonly<TransactionDetailDesktopProps>) {
  return (
    <div className="flex flex-col gap-3 border-b py-4">
      <dl className="flex items-center justify-between gap-4 text-sm">
        <dt className="text-muted-foreground font-medium">Type</dt>
        <dd className="font-semibold">
          {TRANSACTION_TYPE_LABELS[transaction.type]}
        </dd>
      </dl>
      {transaction.refundOf && (
        <p className="text-sm">
          <RefundOfLink refundOf={transaction.refundOf}>
            Refund of{" "}
          </RefundOfLink>
        </p>
      )}
    </div>
  );
}

/** Sections follow the edit form's type rules, so Edit moves nothing. */
function DetailFields({
  transaction,
}: Readonly<TransactionDetailDesktopProps>) {
  const { type, category, tags, destinationWallet } = transaction;
  // A refund's tags are its expense's, which the edit form shows only when there are some.
  const showTags = type !== "refund" || tags.length > 0;
  return (
    <>
      <EntrySection
        title={destinationWallet ? "Amount and wallets" : "Amount and wallet"}
      >
        <ReadField label="Amount">
          <Money amount={transaction.amount} />
        </ReadField>
        <ReadField label={walletTerm(transaction)}>
          <WalletValue wallet={transaction.wallet} />
        </ReadField>
        {destinationWallet && (
          <ReadField label="To">
            <WalletValue wallet={destinationWallet} />
          </ReadField>
        )}
      </EntrySection>
      {type !== "transfer" && (
        <EntrySection title={showTags ? "Category and tags" : "Category"}>
          {category && (
            <ReadField label="Category">
              <CategoryValue category={category} />
            </ReadField>
          )}
          {showTags && (
            <ReadField label="Tags">
              <TagsValue tags={tags} />
            </ReadField>
          )}
        </EntrySection>
      )}
      <EntrySection title="Date and note">
        <ReadField label="Date">
          {formatCalendarDate(transaction.transactionDate)}
        </ReadField>
        <ReadField label="Note">
          <NoteValue note={transaction.note} />
        </ReadField>
      </EntrySection>
    </>
  );
}

interface DetailFooterProps {
  transaction: ApiTransaction;
  refundedLabel?: string;
}

function DetailFooter({
  transaction,
  refundedLabel,
}: Readonly<DetailFooterProps>) {
  const { recordedLabel } = editableTransaction({ transaction });
  return (
    <footer className={cn(ENTRY_CARD_CLASS, "flex flex-col gap-6 py-6")}>
      <p className="text-muted-foreground text-sm leading-normal">
        Recorded {recordedLabel} Bangkok time.
      </p>
      {refundedLabel && <RefundedNote refundedLabel={refundedLabel} />}
    </footer>
  );
}

function ExpenseDetailFooter({
  transaction,
}: Readonly<TransactionDetailDesktopProps>) {
  const { data: refunds } = useSuspenseQuery(
    transactionQueries.refunds(transaction.id),
  );
  const { refundedLabel } = editableTransaction({ transaction, refunds });
  return (
    <DetailFooter transaction={transaction} refundedLabel={refundedLabel} />
  );
}

/**
 * The detail from 1024px: the edit screen's layout, read-only, so pressing
 * Edit changes only what is editable, not where things are.
 */
export function TransactionDetailDesktop({
  transaction,
}: Readonly<TransactionDetailDesktopProps>) {
  const expense = transaction.type === "expense";
  return (
    <Page layout="form">
      <TitleBar
        title={TRANSACTION_TYPE_LABELS[transaction.type]}
        back={<BackLink to="/transactions" aria-label="Back to Transactions" />}
      />
      <div className={ENTRY_GRID_CLASS}>
        <div className="flex min-w-0 flex-col gap-6">
          <div className={ENTRY_CARD_CLASS}>
            <TypeStrip transaction={transaction} />
            <DetailFields transaction={transaction} />
          </div>
          {expense && (
            <ExpenseRefundsSection
              transactionId={transaction.id}
              categoryId={transaction.category?.id}
            />
          )}
          {expense ? (
            <ExpenseDetailFooter transaction={transaction} />
          ) : (
            <DetailFooter transaction={transaction} />
          )}
        </div>
        <EntryRail
          label={`${TRANSACTION_TYPE_LABELS[transaction.type]} summary`}
          className={ENTRY_RAIL_CLASS}
          actions={
            <Link
              to="/transactions/$transactionId/edit"
              params={{ transactionId: transaction.id }}
              className={cn(buttonVariants({ size: "lg" }), "w-full")}
            >
              Edit
            </Link>
          }
        >
          <TransactionAmount transaction={transaction} />
        </EntryRail>
      </div>
    </Page>
  );
}

export function TransactionDetailDesktopLoading() {
  return (
    <Page layout="form" loading>
      <TitleBar title={<Skeleton className="h-8 w-48" />} />
      <output className="sr-only">Loading your records…</output>
      <div aria-hidden="true" className={ENTRY_GRID_CLASS}>
        <div className="flex min-w-0 flex-col gap-6">
          <div className={ENTRY_CARD_CLASS}>
            <div className="border-b py-4">
              <Skeleton className="h-4 w-full" />
            </div>
            {["amount", "category", "date"].map((section) => (
              <div
                key={section}
                className="flex flex-col gap-4 border-t py-5 first:border-t-0"
              >
                <Skeleton className="h-5 w-36" />
                {["label", "value"].map((field) => (
                  <div key={field} className="flex flex-col gap-2">
                    <Skeleton className="h-3 w-16" />
                    <Skeleton className="h-4 w-40 max-w-full" />
                  </div>
                ))}
              </div>
            ))}
          </div>
          <div className={cn(ENTRY_CARD_CLASS, "py-6")}>
            <Skeleton className="h-4 w-64 max-w-full" />
          </div>
        </div>
        <div className="bg-card shadow-card flex flex-col gap-5 rounded-2xl p-6">
          <HeroSkeleton />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
    </Page>
  );
}
