import { useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { apiClient } from "@/core/api/client";
import {
  formatApiMoneyInput,
  parseApiMoney,
  presentApiMoney,
} from "@/core/api/money";
import type { components } from "@/core/api/openapi.gen";
import { walletQueries } from "@/core/api/queries";
import { useFormWrites } from "@/core/api/use-form-writes";
import {
  createWalletFormSchema,
  hasOpeningChanged,
} from "@/features/wallets/wallet-form-schema";
import { WALLET_REFUSAL_WORDING } from "@/features/wallets/wallet-rejection";
import { useToday } from "@/shared/hooks/use-today";

type Wallet = components["schemas"]["Wallet"];
type WalletOpeningRequest = components["schemas"]["WalletOpeningRequest"];
type WalletStateRequest = components["schemas"]["WalletStateRequest"];
type ChangeSource = "savings" | "archive" | "delete" | "other";

const NO_OUTCOME = { error: "", notice: "" };

interface WalletManagementOptions {
  /** Replaces the in-place notice after an Opening correction, such as by leaving the page. */
  onOpeningCorrected?: () => void;
  /** Replaces the default navigation to Wallets after deletion. */
  onDeleted?: () => Promise<void> | void;
  /** Where Archive and Delete feedback renders: `"page"` (default, phone) or `"section"` (desktop). */
  outcomeScope?: "page" | "section";
}

export function useWalletManagement(
  wallet: Readonly<Wallet>,
  {
    onOpeningCorrected,
    onDeleted,
    outcomeScope = "page",
  }: Readonly<WalletManagementOptions> = {},
) {
  const navigate = useNavigate();
  const [amount, setAmount] = useState(() =>
    formatApiMoneyInput(wallet.openingAmount),
  );
  const [date, setDate] = useState(wallet.openingDate);
  const today = useToday();
  const openingSchema = useMemo(
    () =>
      createWalletFormSchema({ today }).pick({
        openingAmount: true,
        openingDate: true,
      }),
    [today],
  );
  // The opening card checks its values before any write starts.
  const [invalidOpening, setInvalidOpening] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [changeSource, setChangeSource] = useState<ChangeSource>("other");

  function sendState(input: WalletStateRequest) {
    return apiClient.PATCH("/v1/wallets/{walletId}", {
      params: { path: { walletId: wallet.id } },
      body: input,
    });
  }
  const { submit, pending, isRunning, serverError } = useFormWrites({
    fields: [],
    writes: {
      opening: {
        kind: "change",
        send: (input: WalletOpeningRequest) =>
          apiClient.PUT("/v1/wallets/{walletId}/opening", {
            params: { path: { walletId: wallet.id } },
            body: input,
          }),
        ...WALLET_REFUSAL_WORDING,
        onDone: () =>
          onOpeningCorrected
            ? onOpeningCorrected()
            : setNotice("Opening balance corrected."),
      },
      archive: {
        kind: "change",
        send: sendState,
        ...WALLET_REFUSAL_WORDING,
        onDone: (changed: Wallet) =>
          setNotice(
            changed.archivedAt
              ? "Wallet archived. Its balance remains in your totals."
              : "Wallet unarchived. You can use it for new entries.",
          ),
      },
      savings: {
        kind: "change",
        send: sendState,
        ...WALLET_REFUSAL_WORDING,
        onDone: (changed: Wallet) =>
          setNotice(
            changed.savings
              ? "Marked as a Savings wallet. Its balance now counts in Set aside."
              : "No longer a Savings wallet. Its balance now counts in Spendable.",
          ),
      },
      remove: {
        kind: "delete",
        send: () =>
          apiClient.DELETE("/v1/wallets/{walletId}", {
            params: { path: { walletId: wallet.id } },
          }),
        ...WALLET_REFUSAL_WORDING,
        retired: [walletQueries.detail(wallet.id).queryKey],
        onDone: () => (onDeleted ? onDeleted() : navigate({ to: "/wallets" })),
      },
    },
  });

  const error = invalidOpening || serverError || "";
  function outcomeFor(source: ChangeSource) {
    return changeSource === source ? { error, notice } : NO_OUTCOME;
  }
  // A change reads back in the card or section that made it, not in others.
  const pageOutcome = outcomeFor("other");
  const savingsOutcome = outcomeFor("savings");
  const archiveOutcome = outcomeFor("archive");
  const deleteOutcome = outcomeFor("delete");

  function beginChange(source: ChangeSource = "other") {
    setChangeSource(source);
    setInvalidOpening("");
    setNotice("");
  }

  async function submitOpening() {
    beginChange();
    const parsed = openingSchema.safeParse({
      openingAmount: amount,
      openingDate: date,
    });
    if (!parsed.success) {
      setInvalidOpening(
        parsed.error.issues.map((issue) => issue.message).join(". "),
      );
      return;
    }

    await submit("opening", {
      amount: presentApiMoney({
        amountInMinorUnits: parsed.data.openingAmount,
        currency: "THB",
      }),
      date: parsed.data.openingDate,
    });
  }

  async function submitArchiveState() {
    if (pending) {
      return;
    }
    beginChange(outcomeScope === "section" ? "archive" : "other");
    await submit("archive", { archived: !archived });
  }

  async function submitSavingsState() {
    if (pending) {
      return;
    }
    beginChange("savings");
    await submit("savings", { savings: !wallet.savings });
  }

  async function submitDelete() {
    beginChange(outcomeScope === "section" ? "delete" : "other");
    await submit("remove");
  }

  const archived = Boolean(wallet.archivedAt);
  // Compared as amounts, so 500 and 500.00 are the same; an invalid entry
  // counts as a change, so Save can explain it.
  const openingChanged = hasOpeningChanged({
    today,
    draftAmount: amount,
    draftDate: date,
    currentAmountInMinorUnits: parseApiMoney(wallet.openingAmount),
    currentDate: wallet.openingDate,
  });

  return {
    amount,
    setAmount,
    date,
    setDate,
    today,
    openingChanged,
    pending,
    archived,
    pageOutcome,
    savingsOutcome,
    archiveOutcome,
    deleteOutcome,
    changeSource,
    confirmDelete,
    setConfirmDelete,
    savingSavings: isRunning("savings"),
    savingOpening: isRunning("opening"),
    submitOpening,
    submitArchiveState,
    submitSavingsState,
    submitDelete,
  };
}
