"use client";

import { useNavigate } from "@tanstack/react-router";
import { EntrySummaryPanel } from "@/features/transactions/components/entry-summary-panel";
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
import type {
  TransactionEntryForm,
  TransactionFormProps,
} from "@/features/transactions/hooks/use-transaction-entry-form";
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
      className={cn(buttonVariants({ variant: "ghost", size: "lg" }), "w-full")}
    >
      Cancel
    </a>
  );
}

interface SaveButtonProps {
  entryForm: TransactionEntryForm;
}

function SaveButton({ entryForm }: Readonly<SaveButtonProps>) {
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
          className="w-full"
          {...state}
        />
      )}
    </form.Subscribe>
  );
}

interface FormSectionProps {
  title: string;
  description: string;
  children: React.ReactNode;
}

/**
 * One titled group of fields. From a 32rem card (a 1440px window with the sidebar open) the
 * title and its description sit beside the fields; below it the title alone
 * sits above them.
 */
function FormSection({
  title,
  description,
  children,
}: Readonly<FormSectionProps>) {
  return (
    // Unnamed on purpose: a section named "Amount and wallet" would answer to the Amount label too.
    <section className="grid grid-cols-1 gap-4 border-t py-6 first:border-t-0 @min-[32rem]:grid-cols-[11rem_minmax(0,1fr)] @min-[32rem]:gap-8">
      <header className="flex flex-col gap-1">
        <h2 className="text-foreground text-base font-semibold">{title}</h2>
        <p className="text-muted-foreground hidden text-sm @min-[32rem]:block">
          {description}
        </p>
      </header>
      <div className="grid grid-cols-1 items-start gap-6 *:min-w-0">
        {children}
      </div>
    </section>
  );
}

/**
 * The entry form from 1024px: a card of titled sections in entry order on 7
 * of 12 columns, and a sticky summary panel ending with Save on the other 5.
 */
export function TransactionFormDesktop(props: Readonly<TransactionFormProps>) {
  const entryForm = useTransactionEntryForm(props, "desktop");
  const { wallets, editing, entry, pending, submit } = entryForm;

  return (
    <form
      noValidate
      className="grid grid-cols-12 items-start gap-8"
      onSubmit={submit}
    >
      <div className="col-span-7 flex min-w-0 flex-col gap-6">
        <ServerErrorNotice entryForm={entryForm} />
        <div className="bg-card shadow-card @container rounded-2xl px-6">
          <TransactionFieldset entryForm={entryForm}>
            {(busy) => (
              <>
                <FormSection
                  title="Type"
                  description="Which way the money moved."
                >
                  <TypeSection entryForm={entryForm} desktop />
                </FormSection>
                <FormSection
                  title="Amount and wallet"
                  description="How much moved, and which wallet it touches."
                >
                  <AmountSection entryForm={entryForm} />
                  <SourceWalletSection entryForm={entryForm} desktop />
                </FormSection>
                <FormSection
                  title="Category and tags"
                  description="What it was for, as reports group it."
                >
                  <CategorySection entryForm={entryForm} busy={busy} desktop />
                  <div className="empty:hidden">
                    <TagsSection entryForm={entryForm} busy={busy} desktop />
                  </div>
                </FormSection>
                <FormSection
                  title="Date and note"
                  description="When it happened, and anything to remember."
                >
                  <DateSection entryForm={entryForm} busy={busy} desktop />
                  <NoteSection entryForm={entryForm} />
                </FormSection>
              </>
            )}
          </TransactionFieldset>
        </div>
        {editing && (
          <div className="bg-card shadow-card rounded-2xl px-6 pb-6 [&>footer]:border-t-0">
            <TransactionEditFooter
              transaction={editing}
              wallets={wallets}
              pending={pending}
            />
          </div>
        )}
      </div>
      <aside className="sticky top-24 col-span-5 min-w-0">
        <EntrySummaryPanel
          entryForm={entryForm}
          actions={
            <>
              <SaveButton entryForm={entryForm} />
              <Cancel href={entry.cancelHref} />
            </>
          }
        />
      </aside>
    </form>
  );
}
