import { isCalendarDate } from "@bookkeeping/domain/dates";
import type { TRANSACTION_PAGE_SIZES } from "@bookkeeping/domain/transactions";
import {
  DEFAULT_TRANSACTION_PAGE_SIZE,
  TRANSACTION_TYPES,
} from "@bookkeeping/domain/transactions";
import { z } from "zod";
import type { TransactionListQuery } from "@/core/api/queries";
import type {
  HistoryFilterKey,
  HistoryFilterValues,
  HistorySearch,
  WalletHistorySearch,
} from "@/features/transactions/history-schema";
import { HISTORY_FILTER_KEYS } from "@/features/transactions/history-schema";

const calendarDate = z.string().refine(isCalendarDate);

/** A client hint mirroring the server's list query shape. */
const transactionFiltersSchema = z
  .object({
    from: calendarDate.optional(),
    to: calendarDate.optional(),
    walletId: z.uuid().optional(),
    categoryId: z.uuid().optional(),
    type: z.enum(TRANSACTION_TYPES).optional(),
    // Repeated: a transaction carrying any of them matches.
    tagId: z.array(z.uuid()).min(1).optional(),
  })
  .refine(
    (value) => !value.from || !value.to || value.from <= value.to,
    "From date must be on or before To date.",
  );

/** The rows per page the address asks for, or the list's default. */
export function historyPageSize({
  pageSize,
}: Readonly<Pick<HistorySearch, "pageSize">>) {
  return pageSize ?? DEFAULT_TRANSACTION_PAGE_SIZE;
}

/** Desktop tables open at a page that fits on screen; the server's default stays for the phone. */
const DESKTOP_PAGE_SIZE = 10 satisfies (typeof TRANSACTION_PAGE_SIZES)[number];

/**
 * The settings for a list read. Phone month sections read newest first at the
 * default size; desktop tables read 10 rows unless the address names a size.
 * Navigation keeps the full address for both compositions.
 */
export function historyReadSearch(
  search: Readonly<HistorySearch>,
  { desktop }: Readonly<{ desktop: boolean }>,
): HistorySearch {
  const { pageSize, sort: _sort, order: _order, ...phone } = search;
  return desktop
    ? { ...search, pageSize: pageSize ?? DESKTOP_PAGE_SIZE }
    : phone;
}

const HISTORY_FIELDS = [...HISTORY_FILTER_KEYS, "tagId"] as const;

type HistoryField = (typeof HISTORY_FIELDS)[number];

const FILTER_ERROR_MESSAGES = {
  from: "Choose a valid From date.",
  to: "Choose a valid To date.",
  walletId: "Choose a valid wallet.",
  categoryId: "Choose a valid category.",
  type: "Choose a valid type.",
  tagId: "Choose tags from the list.",
} as const satisfies Record<HistoryField, string>;

/** One key per filter value: the control's key, or `tagId:<id>` for each chosen tag. */
export type HistoryValueKey = HistoryFilterKey | `tagId:${string}`;

interface HistoryViewBase {
  /** The filter controls' raw values; the page and saved id are not filters. */
  values: HistoryFilterValues;
  /** Whether the address narrows the history at all, valid or not. */
  hasFilters: boolean;
}

interface ValidHistoryView extends HistoryViewBase {
  state: "valid";
  /** The numbered page the address names, with the table's defaults filled in. */
  list: TransactionListQuery;
}

/** Invalid filters have no list query, so they read nothing. */
interface InvalidHistoryView extends HistoryViewBase {
  state: "invalid";
  /** One message per malformed field, or the date order. */
  errors: readonly string[];
  /** The values the history does not accept; a reversed range marks neither date. */
  invalidKeys: ReadonlySet<HistoryValueKey>;
}

export type HistoryView = ValidHistoryView | InvalidHistoryView;

export function filterValues(
  search: Readonly<HistorySearch>,
): HistoryFilterValues {
  const values: HistoryFilterValues = Object.fromEntries(
    HISTORY_FILTER_KEYS.flatMap((key) =>
      search[key] === undefined ? [] : [[key, search[key]]],
    ),
  );
  return search.tagId?.length
    ? { ...values, tagId: [...search.tagId] }
    : values;
}

interface IssueValue {
  field: HistoryField | undefined;
  path: readonly PropertyKey[];
  values: Readonly<HistoryFilterValues>;
}

/** The key of the value an issue names, or none for a cross-field issue. */
function valueKeyOf({
  field,
  path,
  values,
}: Readonly<IssueValue>): HistoryValueKey | undefined {
  if (field !== "tagId") {
    return field;
  }
  const index = path[1];
  const tagId = typeof index === "number" ? values.tagId?.[index] : undefined;
  return tagId === undefined ? undefined : `tagId:${tagId}`;
}

/** The history address parsed once: its filter values and either the list to read or what is wrong. */
export function buildHistoryView(search: Readonly<HistorySearch>): HistoryView {
  const values = filterValues(search);
  const hasFilters = Object.keys(values).length > 0;
  const result = transactionFiltersSchema.safeParse(values);
  if (result.success) {
    return {
      state: "valid",
      values,
      hasFilters,
      list: {
        ...result.data,
        // The query carries text; the address keeps numbers.
        page: String(search.page ?? 1),
        pageSize: `${historyPageSize(search)}`,
        sort: search.sort ?? "date",
        order: search.order ?? "desc",
      },
    };
  }
  const errors = new Set<string>();
  const invalidKeys = new Set<HistoryValueKey>();
  for (const issue of result.error.issues) {
    const field = HISTORY_FIELDS.find((key) => key === issue.path[0]);
    errors.add(field ? FILTER_ERROR_MESSAGES[field] : issue.message);
    const key = valueKeyOf({ field, path: issue.path, values });
    if (key !== undefined) {
      invalidKeys.add(key);
    }
  }
  return {
    state: "invalid",
    values,
    hasFilters,
    errors: [...errors],
    invalidKeys,
  };
}

/**
 * The settings and filters for a wallet's list read. Phone month sections
 * ignore desktop filters and table settings (keeping only `page`, `created`,
 * and `deleted`); desktop reads 10 rows unless the address names a size.
 */
export function walletHistoryReadSearch(
  search: Readonly<WalletHistorySearch>,
  { desktop }: Readonly<{ desktop: boolean }>,
): WalletHistorySearch {
  if (desktop) {
    return historyReadSearch(search, { desktop: true });
  }
  const { page, created, deleted } = search;
  return {
    ...(page !== undefined && { page }),
    ...(created !== undefined && { created }),
    ...(deleted !== undefined && { deleted }),
  };
}

/** One wallet's history parsed once: its filter values and either the list to read or what is wrong. */
export function buildWalletHistoryView(
  walletId: string,
  search: Readonly<WalletHistorySearch>,
): HistoryView {
  const view = buildHistoryView({ ...search, walletId: undefined });
  if (view.state !== "valid") {
    return view;
  }
  return {
    ...view,
    list: { ...view.list, walletId },
  };
}
