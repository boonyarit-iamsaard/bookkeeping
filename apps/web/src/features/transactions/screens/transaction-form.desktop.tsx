"use client";

import { useNavigate } from "@tanstack/react-router";
import { EntrySummaryPanel } from "@/features/transactions/components/entry-summary-panel";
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
import { buttonVariants } from "@/shared/components/ui/button";
import { cn } from "@/shared/helpers/cn";
import { isPlainClick } from "@/shared/helpers/plain-click";

/**
 * The form workspace: the form Card beside the Entry Summary rail, at most
 * 68rem (DESIGN.md `column-form`) and starting at the page frame's leading
 * edge. The loading skeleton and the Load Error card share it.
 */
export const ENTRY_WORKSPACE_GRID =
  "grid max-w-272 grid-cols-[minmax(0,1fr)_20rem] items-start gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]";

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
          className="w-full"
          {...state}
        />
      )}
    </form.Subscribe>
  );
}

interface FormSectionProps {
  title: string;
  children: React.ReactNode;
}

/** One compact titled group of fields, keeping visual order aligned with entry order. */
function FormSection({ title, children }: Readonly<FormSectionProps>) {
  return (
    // Unnamed on purpose: a section named "Amount and wallet" would answer to the Amount label too.
    <section className="flex flex-col gap-4 border-t py-5 first:border-t-0">
      <h2 className="text-foreground text-base font-semibold">{title}</h2>
      <div className="grid grid-cols-1 items-start gap-5 *:min-w-0">
        {children}
      </div>
    </section>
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
 * The entry form from 1024px: mode-aware titled sections in a bounded
 * workspace beside a fixed-width sticky summary rail ending with Save.
 */
export function TransactionFormDesktop(props: Readonly<TransactionFormProps>) {
  const entryForm = useTransactionEntryForm(props, "desktop");
  const { form, wallets, editing, linked, entry, pending, submit } = entryForm;

  return (
    <form noValidate className={ENTRY_WORKSPACE_GRID} onSubmit={submit}>
      <div className="flex min-w-0 flex-col gap-6">
        <ServerErrorNotice entryForm={entryForm} />
        <div className="bg-card shadow-card rounded-2xl px-6">
          <FixedTypeStrip entryForm={entryForm} />
          <TransactionFieldset entryForm={entryForm}>
            {(busy) => (
              <form.Subscribe selector={(state) => state.values.type}>
                {(type) => (
                  <>
                    <FormSection
                      title={
                        type === "transfer"
                          ? "Amount and wallets"
                          : "Amount and wallet"
                      }
                    >
                      <AmountSection entryForm={entryForm} desktop />
                      {!entry.fixedType && (
                        <TypeSection entryForm={entryForm} desktop />
                      )}
                      <SourceWalletSection entryForm={entryForm} desktop />
                      {type === "transfer" && (
                        <DestinationWalletSection
                          entryForm={entryForm}
                          desktop
                        />
                      )}
                    </FormSection>
                    {type !== "transfer" && (
                      <FormSection
                        title={
                          type === "refund" &&
                          (!linked || linked.tags.length === 0)
                            ? "Category"
                            : "Category and tags"
                        }
                      >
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
                      </FormSection>
                    )}
                    <FormSection title="Date and note">
                      <DateSection entryForm={entryForm} busy={busy} desktop />
                      <NoteSection entryForm={entryForm} />
                    </FormSection>
                  </>
                )}
              </form.Subscribe>
            )}
          </TransactionFieldset>
        </div>
        {editing?.type === "expense" && (
          // Desktop shows an expense's refunds here, having no detail screen (ADR 0020).
          <ExpenseRefundsSection
            transactionId={editing.id}
            categoryId={editing.categoryId}
          />
        )}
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
      <EntrySummaryPanel
        entryForm={entryForm}
        className="sticky top-24 max-h-[calc(100dvh-7rem)] min-w-0"
        actions={({ unchanged }) => (
          <>
            <SaveButton entryForm={entryForm} unchanged={unchanged} />
            <Cancel href={entry.cancelHref} />
          </>
        )}
      />
    </form>
  );
}
