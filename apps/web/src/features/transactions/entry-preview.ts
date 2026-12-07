import { formatMoney, parseMoneyInput } from "@bookkeeping/domain/money";
import {
  carriesOwnCategory,
  MAX_TRANSACTION_AMOUNT,
  MIN_TRANSACTION_AMOUNT,
  walletMovements,
} from "@bookkeeping/domain/transactions";
import type { LinkedExpenseView } from "@/features/transactions/transaction.types";
import type { TransactionFormInput } from "@/features/transactions/transaction-form-schema";

/** What the strip shows for a value not yet entered. */
export const MISSING = "—";

/** A wallet as the wallet list reads it: its Closing balance for Today, in satang. */
export interface PreviewWallet {
  id: string;
  name: string;
  balance: bigint;
}

/** An affected wallet: its balance now and after saving; after is null while the entry is incomplete. */
export interface BalancePreview {
  id: string;
  name: string;
  now: bigint;
  after: bigint | null;
  role?: "from" | "to";
}

export interface EntryPreview {
  /** Empty until a wallet is chosen. */
  balances: readonly BalancePreview[];
  /** Set for a refund; after is null while the amount is incomplete or over it. */
  refundAllowance: { now: bigint; after: bigint | null } | null;
  /** True on a Correction when every editable field still matches its saved value. */
  unchanged: boolean;
}

interface EntryPreviewOptions {
  values: Readonly<TransactionFormInput>;
  /** The saved values a Correction started from. */
  saved?: Readonly<TransactionFormInput>;
  /** The expense a refund returns money for. */
  linkedExpense?: Readonly<LinkedExpenseView>;
  wallets: readonly PreviewWallet[];
}

/** The amount in satang, or null while it is empty, unreadable or out of range. */
function amountOf(text: string): bigint | null {
  const parsed = parseMoneyInput({ text, currency: "THB" });
  return parsed.ok &&
    parsed.value >= MIN_TRANSACTION_AMOUNT &&
    parsed.value <= MAX_TRANSACTION_AMOUNT
    ? parsed.value
    : null;
}

function movementOf(
  values: Readonly<TransactionFormInput>,
): Map<string, bigint> | null {
  const amount = amountOf(values.amount);
  const { type, walletId } = values;
  const destinationWalletId = values.destinationWalletId ?? "";
  if (amount === null || !walletId) {
    return null;
  }
  if (type === "transfer") {
    return destinationWalletId && destinationWalletId !== walletId
      ? walletMovements({ type, walletId, destinationWalletId, amount })
      : null;
  }
  return walletMovements({ type, walletId, amount });
}

function chosenWallets(values: Readonly<TransactionFormInput>): string[] {
  return [
    values.walletId,
    values.type === "transfer" ? values.destinationWalletId : "",
  ].filter((id): id is string => Boolean(id));
}

/** A satang figure with a true minus, or "—" while it is unknown. */
export function previewMoney(amount: bigint | null): string {
  return amount === null
    ? MISSING
    : formatMoney({ amountInMinorUnits: amount, currency: "THB" });
}

/** Whether two tag lists name the same tags, in any order. */
function sameTags(left: readonly string[], right: readonly string[]): boolean {
  const kept = new Set(left);
  return left.length === right.length && right.every((id) => kept.has(id));
}

/** Whether a Correction's live values still match the saved transaction. */
export function isEntryUnchanged(
  values: Readonly<TransactionFormInput>,
  saved: Readonly<TransactionFormInput> | undefined,
): boolean {
  if (!saved) {
    return false;
  }
  const currentAmount = amountOf(values.amount);
  const savedAmount = amountOf(saved.amount);
  const sameAmount =
    currentAmount !== null && savedAmount !== null
      ? currentAmount === savedAmount
      : values.amount.trim() === saved.amount.trim();
  const sameDestination =
    values.type === "transfer"
      ? (values.destinationWalletId ?? "") === (saved.destinationWalletId ?? "")
      : true;
  const sameCategory = carriesOwnCategory(values)
    ? values.categoryId === saved.categoryId
    : true;

  return (
    values.type === saved.type &&
    sameAmount &&
    values.walletId === saved.walletId &&
    sameDestination &&
    sameCategory &&
    values.transactionDate === saved.transactionDate &&
    values.note.trim() === saved.note.trim() &&
    sameTags(values.tagIds, saved.tagIds)
  );
}

function resolveRole(
  walletId: string,
  values: Readonly<TransactionFormInput>,
): BalancePreview["role"] {
  if (values.type !== "transfer") {
    return undefined;
  }
  if (walletId === values.walletId) {
    return "from";
  }
  return walletId === values.destinationWalletId ? "to" : undefined;
}

function balancesOf({
  values,
  saved,
  wallets,
}: Readonly<EntryPreviewOptions>): BalancePreview[] {
  const reversed = (saved && movementOf(saved)) || new Map<string, bigint>();
  const applied = movementOf(values);
  const ids = new Set([...reversed.keys(), ...chosenWallets(values)]);
  // shortcut: a wallet missing from the list (archived) is left out, add it if the list ever omits a chosen wallet.
  return [...ids].flatMap((id) => {
    const wallet = wallets.find((item) => item.id === id);
    if (!wallet) {
      return [];
    }
    const { name, balance } = wallet;
    const after =
      applied === null
        ? null
        : balance - (reversed.get(id) ?? 0n) + (applied.get(id) ?? 0n);
    const role = resolveRole(id, values);
    return [
      role
        ? { id, name, now: balance, after, role }
        : { id, name, now: balance, after },
    ];
  });
}

function refundAllowanceOf({
  values,
  saved,
  linkedExpense,
}: Readonly<EntryPreviewOptions>): EntryPreview["refundAllowance"] {
  if (!linkedExpense) {
    return null;
  }
  // The linked allowance leaves out the refund being corrected.
  const allowance = linkedExpense.refundAllowance;
  const amount = amountOf(values.amount);
  return {
    now: allowance - (saved ? (amountOf(saved.amount) ?? 0n) : 0n),
    after: amount === null || amount > allowance ? null : allowance - amount,
  };
}

/** Balance preview and unchanged status for the desktop entry strip, from live form values. */
export function entryPreview(
  options: Readonly<EntryPreviewOptions>,
): EntryPreview {
  return {
    balances: balancesOf(options),
    refundAllowance: refundAllowanceOf(options),
    unchanged: isEntryUnchanged(options.values, options.saved),
  };
}
