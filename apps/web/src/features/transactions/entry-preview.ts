import { formatCalendarDate } from "@bookkeeping/domain/dates";
import { formatMoney, parseMoneyInput } from "@bookkeeping/domain/money";
import {
  carriesOwnCategory,
  MAX_TRANSACTION_AMOUNT,
  MIN_TRANSACTION_AMOUNT,
  walletMovements,
} from "@bookkeeping/domain/transactions";
import { categoryPath } from "@/features/categories/category-search";
import type {
  CategoryOption,
  LinkedExpenseView,
} from "@/features/transactions/transaction.types";
import type { TransactionFormInput } from "@/features/transactions/transaction-form-schema";
import { TRANSACTION_TYPE_LABELS } from "@/features/transactions/transaction-labels";
import { pluralize } from "@/shared/helpers/pluralize";

/** What the panel shows for a value not yet entered. */
export const MISSING = "—";

/** A wallet as the wallet list reads it: its Closing balance for Today, in satang. */
export interface PreviewWallet {
  id: string;
  name: string;
  balance: bigint;
}

/** The entry field or expense fact a panel line reads back. */
export type PreviewRowKey =
  | "type"
  | "amount"
  | "wallet"
  | "from"
  | "to"
  | "category"
  | "date"
  | "note"
  | "tags"
  | "expense"
  | "spentOn"
  | "refundAllowance";

/** One line of the panel: a value, or a changed value as "was → value". */
export interface PreviewRow {
  key: PreviewRowKey;
  label: string;
  value: string;
  /** Set on a Correction's changed value. */
  was?: string;
  /** A money figure is set in tabular figures. */
  kind: "text" | "money";
}

/** An affected wallet: its balance now and after saving; after is null while the entry is incomplete. */
export interface BalancePreview {
  id: string;
  name: string;
  now: bigint;
  after: bigint | null;
}

export interface EntryPreview {
  /**
   * A new record's echo; a Correction's changed values only, empty for
   * "No changes yet"; a new refund's expense.
   */
  rows: readonly PreviewRow[];
  /** Empty until a wallet is chosen. */
  balances: readonly BalancePreview[];
  /** Set for a refund; after is null while the amount is incomplete or over it. */
  refundAllowance: { now: bigint; after: bigint | null } | null;
}

interface EntryPreviewOptions {
  values: Readonly<TransactionFormInput>;
  /** The saved values a Correction started from. */
  saved?: Readonly<TransactionFormInput>;
  /** The expense a refund returns money for. */
  linkedExpense?: Readonly<LinkedExpenseView>;
  wallets: readonly PreviewWallet[];
  categories: readonly CategoryOption[];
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

function walletName(
  wallets: readonly PreviewWallet[],
  id: string | undefined,
): string {
  return wallets.find((wallet) => wallet.id === id)?.name ?? MISSING;
}

function echoRows(
  values: Readonly<TransactionFormInput>,
  { wallets, categories }: Readonly<EntryPreviewOptions>,
): PreviewRow[] {
  const category = categories.find((item) => item.id === values.categoryId);
  const rows: PreviewRow[] = [
    {
      key: "type",
      label: "Type",
      value: TRANSACTION_TYPE_LABELS[values.type],
      kind: "text",
    },
    {
      key: "amount",
      label: "Amount",
      value: previewMoney(amountOf(values.amount)),
      kind: "money",
    },
  ];
  if (values.type === "transfer") {
    rows.push(
      {
        key: "from",
        label: "From",
        value: walletName(wallets, values.walletId),
        kind: "text",
      },
      {
        key: "to",
        label: "To",
        value: walletName(wallets, values.destinationWalletId),
        kind: "text",
      },
    );
  } else {
    rows.push({
      key: "wallet",
      label: "Wallet",
      value: walletName(wallets, values.walletId),
      kind: "text",
    });
  }
  if (carriesOwnCategory(values)) {
    rows.push({
      key: "category",
      label: "Category",
      value: category ? categoryPath(category, categories) : MISSING,
      kind: "text",
    });
  }
  rows.push(
    {
      key: "date",
      label: "Date",
      value: formatCalendarDate(values.transactionDate),
      kind: "text",
    },
    {
      key: "note",
      label: "Note",
      value: values.note.trim() || MISSING,
      kind: "text",
    },
    {
      key: "tags",
      label: "Tags",
      value: values.tagIds.length
        ? pluralize(values.tagIds.length, "tag")
        : MISSING,
      kind: "text",
    },
  );
  return rows;
}

/** Whether two tag lists name the same tags, in any order. */
function sameTags(left: readonly string[], right: readonly string[]): boolean {
  const kept = new Set(left);
  return left.length === right.length && right.every((id) => kept.has(id));
}

function correctionRows(
  saved: Readonly<TransactionFormInput>,
  options: Readonly<EntryPreviewOptions>,
): PreviewRow[] {
  const before = echoRows(saved, options);
  return echoRows(options.values, options).flatMap((row) => {
    const was = before.find((item) => item.key === row.key)?.value;
    // A tag swap keeps the count, so tags compare by identity.
    const unchanged =
      row.key === "tags"
        ? sameTags(saved.tagIds, options.values.tagIds)
        : was === row.value;
    return unchanged ? [] : [{ ...row, was }];
  });
}

function rowsOf(options: Readonly<EntryPreviewOptions>): PreviewRow[] {
  const { values, saved, linkedExpense } = options;
  if (saved) {
    return correctionRows(saved, options);
  }
  if (linkedExpense) {
    return [
      {
        key: "expense",
        label: "Original expense",
        // A word joiner after the minus: a figure never breaks from its sign.
        value: `${linkedExpense.categoryLabel} · ${linkedExpense.amountLabel.replace("−", "−⁠")}`,
        kind: "text",
      },
      {
        key: "spentOn",
        label: "Spent on",
        value: formatCalendarDate(linkedExpense.transactionDate),
        kind: "text",
      },
      {
        key: "amount",
        label: "Refund amount",
        value: previewMoney(amountOf(values.amount)),
        kind: "money",
      },
      {
        key: "wallet",
        label: "Received in",
        value: walletName(options.wallets, values.walletId),
        kind: "text",
      },
      {
        key: "date",
        label: "Date",
        value: formatCalendarDate(values.transactionDate),
        kind: "text",
      },
    ];
  }
  return echoRows(values, options).filter(
    (row) => row.key !== "note" && row.key !== "tags",
  );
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
    return [{ id, name, now: balance, after }];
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

/** Everything the entry's summary panel shows, from the live form values. */
export function entryPreview(
  options: Readonly<EntryPreviewOptions>,
): EntryPreview {
  return {
    rows: rowsOf(options),
    balances: balancesOf(options),
    refundAllowance: refundAllowanceOf(options),
  };
}
