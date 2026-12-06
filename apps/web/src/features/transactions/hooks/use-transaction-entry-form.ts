import { addDays } from "@bookkeeping/domain/dates";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useCategoryCatalog } from "@/features/categories/hooks/use-category-catalog";
import { useTransactionForm } from "@/features/transactions/hooks/use-transaction-form";
import type { WalletOption } from "@/features/transactions/transaction.types";
import type { EntryMode } from "@/features/transactions/transaction-entry";
import { openEntry } from "@/features/transactions/transaction-entry";
import { useToday } from "@/shared/hooks/use-today";

/** What both compositions of the entry form are given. */
export interface TransactionFormProps {
  wallets: readonly WalletOption[];
  mode: EntryMode;
}

/**
 * Everything the phone and desktop compositions of the entry form share: the
 * opened entry and the form state and its writes. They share no layout. On
 * phone Escape cancels and every Save returns to history or its origin; on
 * desktop Escape does nothing and a correction or refund returns to its
 * detail (ADR 0019).
 */
export function useTransactionEntryForm(
  { wallets, mode }: Readonly<TransactionFormProps>,
  shell: "phone" | "desktop",
) {
  const navigate = useNavigate();
  const formRef = useRef<HTMLFormElement>(null);
  const { categories } = useCategoryCatalog();
  const today = useToday();
  const [openedOn] = useState(today);
  const entry = useMemo(
    () => openEntry({ mode, categories, today: openedOn }),
    [mode, categories, openedOn],
  );
  const { correcting: editing, linkedExpense: linked, cancelHref } = entry;
  const archivedWallet =
    mode.kind === "refund" && mode.expense.wallet.archived
      ? mode.expense.wallet
      : undefined;

  useEffect(() => {
    const element = formRef.current;
    if (!element || shell !== "phone") {
      return;
    }
    const formElement = element;
    function cancelOnEscape(event: KeyboardEvent) {
      if (
        event.key === "Escape" &&
        !event.defaultPrevented &&
        event.target instanceof Node &&
        formElement.contains(event.target)
      ) {
        event.preventDefault();
        void navigate({ href: cancelHref });
      }
    }
    document.addEventListener("keydown", cancelOnEscape);
    return () => document.removeEventListener("keydown", cancelOnEscape);
  }, [navigate, cancelHref, shell]);

  const state = useTransactionForm({
    entry,
    wallets,
    categories,
    today,
    returnToDetail: shell === "desktop",
  });
  const { form, clearFieldError } = state;

  function swapWallets() {
    const from = form.getFieldValue("walletId");
    const to = form.getFieldValue("destinationWalletId");
    if (!from || !to) {
      return;
    }
    form.setFieldValue("walletId", to);
    form.setFieldValue("destinationWalletId", from);
    clearFieldError("walletId");
    clearFieldError("destinationWalletId");
    clearFieldError("transactionDate");
  }

  return {
    ...state,
    formRef,
    wallets,
    mode,
    entry,
    editing,
    linked,
    archivedWallet,
    today,
    yesterday: addDays(today, -1),
    swapWallets,
    submit: (event: React.SyntheticEvent) => {
      event.preventDefault();
      event.stopPropagation();
      void form.handleSubmit();
    },
  };
}

export type TransactionEntryForm = ReturnType<typeof useTransactionEntryForm>;
