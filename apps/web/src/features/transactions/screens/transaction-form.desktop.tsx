"use client";

import { useNavigate } from "@tanstack/react-router";
import {
  ENTRY_CARD_CLASS,
  ENTRY_GRID_CLASS,
  ENTRY_RAIL_CLASS,
  EntrySection,
} from "@/features/transactions/components/entry-layout";
import { EntrySummaryPanel } from "@/features/transactions/components/entry-summary-panel";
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
    <form noValidate className={ENTRY_GRID_CLASS} onSubmit={submit}>
      <div className="flex min-w-0 flex-col gap-6">
        <ServerErrorNotice entryForm={entryForm} />
        <div className={ENTRY_CARD_CLASS}>
          <FixedTypeStrip entryForm={entryForm} />
          <TransactionFieldset entryForm={entryForm}>
            {(busy) => (
              <form.Subscribe selector={(state) => state.values.type}>
                {(type) => (
                  <>
                    <EntrySection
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
                    </EntrySection>
                    {type !== "transfer" && (
                      <EntrySection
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
                      </EntrySection>
                    )}
                    <EntrySection title="Date and note">
                      <DateSection entryForm={entryForm} busy={busy} desktop />
                      <NoteSection entryForm={entryForm} />
                    </EntrySection>
                  </>
                )}
              </form.Subscribe>
            )}
          </TransactionFieldset>
        </div>
        {editing && (
          <div className={cn(ENTRY_CARD_CLASS, "pb-6 [&>footer]:border-t-0")}>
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
        className={ENTRY_RAIL_CLASS}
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
