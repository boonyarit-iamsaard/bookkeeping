import type { CalendarDate } from "../dates/dates";
import type { TransactionTag } from "../tags/tag.types";
import type { WalletType } from "../wallets/wallet.types";

// Plain value set, kept apart from the Drizzle table so client code can
// import it without pulling drizzle-orm into its bundle.
export const TRANSACTION_TYPES = [
  "income",
  "expense",
  "transfer",
  "refund",
] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

/** Transaction amounts are ฿0.01–฿99,999,999.99 inclusive, in satang. */
export const MIN_TRANSACTION_AMOUNT = 1n;
export const MAX_TRANSACTION_AMOUNT = 9_999_999_999n;
export const MAX_NOTE_LENGTH = 200;

/** What a transaction list sorts by; amount compares size, not sign. */
export const TRANSACTION_LIST_SORTS = ["date", "amount"] as const;
export type TransactionListSort = (typeof TRANSACTION_LIST_SORTS)[number];
export const TRANSACTION_LIST_ORDERS = ["asc", "desc"] as const;
export type TransactionListOrder = (typeof TRANSACTION_LIST_ORDERS)[number];
/** The rows per page a numbered transaction list offers. */
export const TRANSACTION_PAGE_SIZES = [10, 25, 50, 100] as const;
/** The rows per page until the owner picks another. */
export const DEFAULT_TRANSACTION_PAGE_SIZE =
  50 satisfies (typeof TRANSACTION_PAGE_SIZES)[number];

/** A numbered list's page: a whole number from 1 that its address text reads back exactly. */
export function isTransactionListPage(page: number) {
  return Number.isSafeInteger(page) && page >= 1;
}

/** The types the general creation picker offers; a refund starts from its expense. */
export const CREATABLE_TRANSACTION_TYPES = [
  "income",
  "expense",
  "transfer",
] as const;

/** The types that name their own category and tags. */
export type SelfDescribedTransactionType = "income" | "expense";

interface Typed {
  type: TransactionType;
}

type SelfDescribed<T extends Typed> = T & {
  type: SelfDescribedTransactionType;
};

function isSelfDescribed(type: TransactionType): boolean {
  return type === "income" || type === "expense";
}

/**
 * Only income and expense name a category: a refund's is its expense's and a
 * transfer has none. Narrows a request union to its self-described members.
 */
export function carriesOwnCategory<T extends Typed>(
  transaction: T,
): transaction is SelfDescribed<T> {
  return isSelfDescribed(transaction.type);
}

/** Only income and expense name tags: a refund's are its expense's and a transfer has none. */
export function carriesOwnTags<T extends Typed>(
  transaction: T,
): transaction is SelfDescribed<T> {
  return isSelfDescribed(transaction.type);
}

export type WalletMovementInput =
  | {
      type: Exclude<TransactionType, "transfer">;
      walletId: string;
      amount: bigint;
    }
  | {
      type: "transfer";
      walletId: string;
      destinationWalletId: string;
      amount: bigint;
    };

/**
 * How a transaction moves each wallet's balance, in minor units: income and
 * refund add to their wallet, expense subtracts, and a transfer moves money
 * from its Source wallet to its Destination wallet. Server balances stay in
 * SQL; this serves client previews.
 */
export function walletMovements(
  movement: Readonly<WalletMovementInput>,
): Map<string, bigint> {
  const { type, walletId, amount } = movement;
  if (type === "transfer") {
    return new Map([
      [walletId, -amount],
      [movement.destinationWalletId, amount],
    ]);
  }
  return new Map([[walletId, type === "expense" ? -amount : amount]]);
}

export interface TransactionWalletReference {
  id: string;
  name: string;
  type: WalletType;
  archived: boolean;
}

export interface TransactionDetail {
  id: string;
  type: TransactionType;
  currency: "THB";
  amount: bigint;
  transactionDate: CalendarDate;
  note: string;
  /** The server instant of the original entry. */
  recordedAt: Date;
  wallet: TransactionWalletReference;
  destinationWallet: TransactionWalletReference | null;
  /** A refund's category is always its expense's current category. */
  category: {
    id: string;
    name: string;
    iconId: string;
    parentName: string | null;
  } | null;
  /** The expense a refund returns money for; null for every other type. */
  refundOf: LinkedExpense | null;
  /** By name; a refund carries its expense's current tags and a transfer none. */
  tags: readonly TransactionTag[];
}

export interface LinkedExpense {
  id: string;
  amount: bigint;
  transactionDate: CalendarDate;
}

/** A refund as it counts against its expense's refund allowance. */
export interface RefundSummary {
  id: string;
  amount: bigint;
  transactionDate: CalendarDate;
  wallet: TransactionWalletReference;
}

export interface ExpenseRefunds {
  refunds: readonly RefundSummary[];
  /** Nondeleted refunds combined. */
  refundedTotal: bigint;
  /** The expense amount less the refunded total; never negative. */
  refundAllowance: bigint;
}

export const TRANSACTION_CHANGE_ACTIONS = ["edit", "delete"] as const;
export type TransactionChangeAction =
  (typeof TRANSACTION_CHANGE_ACTIONS)[number];

/**
 * The fields of a transaction that carry financial or descriptive meaning,
 * frozen as they stood before and after a change. Amounts are decimal
 * strings because JSON has no bigint. Transfers add their destination and
 * refunds their expense; the link never changes, so it is kept for the record.
 */
export interface TransactionSnapshot {
  type: TransactionType;
  walletId: string;
  categoryId: string | null;
  destinationWalletId?: string | null;
  refundOfTransactionId?: string | null;
  amount: string;
  transactionDate: string;
  note: string;
  /** Sorted; absent when an income or expense carries none, and always for other types. */
  tagIds?: readonly string[];
}

export interface TransactionChange {
  action: TransactionChangeAction;
  before: TransactionSnapshot;
  after: TransactionSnapshot | null;
  changedAt: Date;
}

export interface TransactionFilters {
  from?: CalendarDate;
  to?: CalendarDate;
  walletId?: string;
  categoryId?: string;
  type?: TransactionType;
  /** Any of these tags; a refund matches through its expense's tags. */
  tagIds?: readonly string[];
}

/** Summary totals and counts across every transaction matching a list's filters. */
export interface TransactionListSummary {
  income: bigint;
  netExpenses: bigint;
  net: bigint;
  incomeCount: number;
  expenseCount: number;
  refundCount: number;
}

/** The figures of any inclusive date range: Net expenses and Net as CONTEXT.md defines them. */
export interface RangeSummary {
  income: bigint;
  grossExpenses: bigint;
  refunds: bigint;
  netExpenses: bigint;
  net: bigint;
  transactionCount: number;
}

export interface MonthlySummary extends RangeSummary {
  month: string;
}

export interface DailySummary extends RangeSummary {
  date: string;
}

/** The figures of an inclusive range of Bangkok calendar dates. */
export interface DateRangeSummary extends RangeSummary {
  start: string;
  end: string;
}

/** Every day of a month with its figures, oldest first. */
export interface DailyBreakdown {
  month: string;
  days: readonly DailySummary[];
}

/** One child category's Category spending for a month or date range; it may be negative. */
export interface ChildCategorySpending {
  id: string;
  name: string;
  sortOrder: number;
  spending: bigint;
}

/** One expense parent's Category spending for a month or date range; it may be negative. */
export interface ParentCategorySpending {
  id: string;
  name: string;
  sortOrder: number;
  isUncategorized: boolean;
  /** The parent's own amount plus every child's. */
  spending: bigint;
  /** The amount filed directly on the parent rather than a child. */
  directSpending: bigint;
  /** Children with activity in the period, in category order. */
  children: readonly ChildCategorySpending[];
}

export interface CategorySpending extends CategorySpendingFigures {
  month: string;
}

/** Category spending for an inclusive range of Bangkok calendar dates. */
export interface RangeCategorySpending extends CategorySpendingFigures {
  start: string;
  end: string;
}

export interface CategorySpendingFigures {
  /** The sum of every parent's spending: the period's Net expenses. */
  netExpenses: bigint;
  /**
   * The Category share base: the sum of the parents whose spending is above
   * zero. It exceeds Net expenses when a parent's refunds outran its spending,
   * and is zero when no parent is positive.
   */
  shareBase: bigint;
  /** Parents with activity in the period, in category order, Uncategorized last. */
  parents: readonly ParentCategorySpending[];
}

/** The total Closing balance at the end of one calendar date. */
export interface ClosingBalanceEntry {
  date: CalendarDate;
  /** Every opened wallet's Closing balance summed; null before any opened. */
  total: bigint | null;
  /**
   * The requested wallet's Closing balance; null before its opening date,
   * absent when no wallet was requested.
   */
  wallet?: bigint | null;
}

export interface ClosingBalances {
  month: string;
  /** The month's days through today in Bangkok, oldest first; none for a future month. */
  entries: readonly ClosingBalanceEntry[];
}
