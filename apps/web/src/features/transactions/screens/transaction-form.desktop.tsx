"use client";

import { Dialog } from "@base-ui/react/dialog";
import { useNavigate } from "@tanstack/react-router";
import { BalancePreviewStrip } from "@/features/transactions/components/balance-preview-strip";
import { ExpenseRefundsSection } from "@/features/transactions/components/transaction-detail-actions";
import {
  TransactionEditFooter,
  TransactionSaveButton,
} from "@/features/transactions/components/transaction-form-actions";
import { LinkedExpenseChip } from "@/features/transactions/components/transaction-form-fields";
import {
  AmountSection,
  CategorySection,
  DateSection,
  DestinationWalletSection,
  NoteSection,
  ServerErrorNotice,
  SourceWalletSection,
  TagsSection,
  TransactionFieldset,
  TypeSection,
} from "@/features/transactions/components/transaction-form-sections";
import type {
  TransactionEntryForm,
  TransactionFormProps,
} from "@/features/transactions/hooks/use-transaction-entry-form";
import { useTransactionEntryForm } from "@/features/transactions/hooks/use-transaction-entry-form";
import { TRANSACTION_TYPE_LABELS } from "@/features/transactions/transaction-labels";
import { Button, buttonVariants } from "@/shared/components/ui/button";
import { isPlainClick } from "@/shared/helpers/plain-click";

/**
 * The single-column 30rem (480px) desktop entry column, shared by direct-URL
 * pages and the loading skeleton.
 */
export const DESKTOP_ENTRY_COLUMN =
  "mx-auto flex w-full max-w-120 flex-col gap-6 sm:gap-8";

interface CancelProps {
  href: string;
}

/** Leads back to where the entry opened. */
function Cancel({ href }: Readonly<CancelProps>) {
  const navigate = useNavigate();
  return (
    <a
      href={href}
      onClick={(event) => {
        if (isPlainClick(event)) {
          event.preventDefault();
          void navigate({ href });
        }
      }}
      className={buttonVariants({ variant: "ghost", size: "lg" })}
    >
      Cancel
    </a>
  );
}

interface SaveButtonProps {
  entryForm: TransactionEntryForm;
  unchanged?: boolean;
}

function SaveButton({ entryForm, unchanged }: Readonly<SaveButtonProps>) {
  const { form, wallets, pending } = entryForm;
  return (
    <form.Subscribe
      selector={(state) => ({
        isSubmitting: state.isSubmitting,
        type: state.values.type,
        amount: state.values.amount,
        walletId: state.values.walletId,
        destinationWalletId: state.values.destinationWalletId,
      })}
    >
      {(state) => (
        <TransactionSaveButton
          wallets={wallets}
          pending={pending}
          plain
          unchanged={unchanged}
          {...state}
        />
      )}
    </form.Subscribe>
  );
}

interface FixedTypeStripProps {
  entryForm: TransactionEntryForm;
}

function FixedTypeStrip({ entryForm }: Readonly<FixedTypeStripProps>) {
  const { entry, linked } = entryForm;
  if (!entry.fixedType) {
    return null;
  }
  return (
    <div className="flex flex-col gap-3 border-b py-4">
      <div className="flex items-center justify-between gap-4 text-sm">
        <span className="text-muted-foreground font-medium">Type</span>
        <span className="font-semibold">
          {TRANSACTION_TYPE_LABELS[entry.fixedType]}
        </span>
      </div>
      {linked && <LinkedExpenseChip expense={linked} />}
    </div>
  );
}

/**
 * The entry form from 1024px: a single-column 30rem (480px) stack of
 * hairline-divided field groups ending with a compact Balance after saving
 * strip pinned above Cancel and plain Save.
 */
export function TransactionFormDesktop(props: Readonly<TransactionFormProps>) {
  const entryForm = useTransactionEntryForm(props, "desktop");
  const { form, wallets, editing, entry, hosted, pending, submit } = entryForm;

  return (
    <form
      noValidate
      className={
        hosted
          ? "flex min-h-0 flex-1 flex-col"
          : "bg-card shadow-card flex w-full max-w-120 flex-col overflow-hidden rounded-2xl"
      }
      onSubmit={submit}
    >
      <div
        className={
          hosted
            ? "min-h-0 flex-1 [scrollbar-width:thin] overflow-y-auto px-6"
            : "flex min-h-0 flex-1 flex-col px-6"
        }
      >
        <div className="pt-5 empty:hidden">
          <ServerErrorNotice entryForm={entryForm} />
        </div>
        <FixedTypeStrip entryForm={entryForm} />
        <TransactionFieldset entryForm={entryForm}>
          {(busy) => (
            <form.Subscribe selector={(state) => state.values.type}>
              {(type) => (
                <>
                  <div className="flex flex-col gap-5 py-5">
                    <AmountSection entryForm={entryForm} desktop />
                    {!entry.fixedType && (
                      <TypeSection entryForm={entryForm} desktop />
                    )}
                    <SourceWalletSection entryForm={entryForm} desktop />
                    {type === "transfer" && (
                      <DestinationWalletSection entryForm={entryForm} desktop />
                    )}
                  </div>
                  {type !== "transfer" && (
                    <div className="flex flex-col gap-5 border-t py-5">
                      <CategorySection
                        entryForm={entryForm}
                        busy={busy}
                        desktop
                      />
                      <div className="empty:hidden">
                        <TagsSection
                          entryForm={entryForm}
                          busy={busy}
                          desktop
                        />
                      </div>
                    </div>
                  )}
                  <div className="flex flex-col gap-5 border-t py-5">
                    <DateSection entryForm={entryForm} busy={busy} desktop />
                    <NoteSection entryForm={entryForm} desktop />
                  </div>
                </>
              )}
            </form.Subscribe>
          )}
        </TransactionFieldset>
        {editing?.type === "expense" && (
          // Desktop shows an expense's refunds here, having no detail screen (ADR 0020).
          <div className="border-t py-5">
            <ExpenseRefundsSection
              transactionId={editing.id}
              categoryId={editing.categoryId}
            />
          </div>
        )}
        {editing && (
          <div className="pb-5">
            <TransactionEditFooter
              transaction={editing}
              wallets={wallets}
              pending={pending}
              onDeleted={props.host?.onDeleted}
            />
          </div>
        )}
      </div>
      <BalancePreviewStrip
        entryForm={entryForm}
        className={hosted ? "shrink-0" : "sticky bottom-0"}
        renderActions={({ unchanged }) => (
          <>
            {hosted ? (
              <Dialog.Close
                render={<Button type="button" variant="ghost" size="lg" />}
              >
                Cancel
              </Dialog.Close>
            ) : (
              <Cancel href={entry.cancelHref} />
            )}
            <SaveButton entryForm={entryForm} unchanged={unchanged} />
          </>
        )}
      />
    </form>
  );
}
