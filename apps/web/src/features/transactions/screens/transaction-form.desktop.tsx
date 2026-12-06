"use client";

import { useNavigate } from "@tanstack/react-router";
import {
  TransactionEditFooter,
  TransactionSaveButton,
} from "@/features/transactions/components/transaction-form-actions";
import {
  AmountSection,
  CategorySection,
  DateSection,
  NoteSection,
  ServerErrorNotice,
  SourceWalletSection,
  TagsSection,
  TransactionFieldset,
  TypeSection,
} from "@/features/transactions/components/transaction-form-sections";
import type { TransactionFormProps } from "@/features/transactions/hooks/use-transaction-entry-form";
import { useTransactionEntryForm } from "@/features/transactions/hooks/use-transaction-entry-form";
import { buttonVariants } from "@/shared/components/ui/button";
import { cn } from "@/shared/helpers/cn";
import { isPlainClick } from "@/shared/helpers/plain-click";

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

/**
 * The entry form from 1024px, a page's card: related fields in two columns,
 * and Save and Cancel at its foot.
 */
export function TransactionFormDesktop(props: Readonly<TransactionFormProps>) {
  const entryForm = useTransactionEntryForm(props, "desktop");
  const { form, wallets, editing, entry, pending, submit } = entryForm;

  return (
    <form
      noValidate
      className="bg-card shadow-card flex min-h-0 flex-auto flex-col overflow-hidden rounded-2xl"
      onSubmit={submit}
    >
      <div className="flex min-h-0 flex-auto [scrollbar-width:thin] flex-col gap-6 overflow-y-auto px-6 py-6 *:shrink-0">
        <ServerErrorNotice entryForm={entryForm} />

        <TransactionFieldset entryForm={entryForm}>
          {(busy) => (
            <div className="grid grid-cols-2 items-start gap-x-6 gap-y-6 *:min-w-0">
              <AmountSection entryForm={entryForm} />
              {/* A fixed type brings the linked expense and a long note: full width. */}
              <div className={cn(entry.fixedType && "col-span-2")}>
                <TypeSection entryForm={entryForm} />
              </div>
              <SourceWalletSection entryForm={entryForm} desktop />
              <CategorySection entryForm={entryForm} busy={busy} desktop />
              <div className="col-span-2 empty:hidden">
                <TagsSection entryForm={entryForm} busy={busy} desktop />
              </div>
              <DateSection entryForm={entryForm} busy={busy} desktop />
              <NoteSection entryForm={entryForm} />
            </div>
          )}
        </TransactionFieldset>

        {editing && (
          <TransactionEditFooter
            transaction={editing}
            wallets={wallets}
            pending={pending}
          />
        )}
      </div>

      <footer className="flex shrink-0 items-center justify-end gap-3 border-t px-6 pt-4 pb-6">
        <Cancel href={entry.cancelHref} />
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
              {...state}
            />
          )}
        </form.Subscribe>
      </footer>
    </form>
  );
}
