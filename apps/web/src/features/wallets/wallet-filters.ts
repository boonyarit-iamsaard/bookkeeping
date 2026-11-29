import { WALLET_TYPES } from "@bookkeeping/domain/wallets";
import { z } from "zod";
import { parseApiMoney, presentApiMoney } from "@/core/api/money";
import type { components } from "@/core/api/openapi.gen";
import { WALLET_TYPE_LABELS } from "@/features/wallets/wallet-labels";
import { searchValue } from "@/shared/helpers/search-value";

type ApiMoney = components["schemas"]["Money"];
type ApiWallet = components["schemas"]["Wallet"];

export const WALLET_STATUS_FILTERS = ["active", "archived"] as const;
export type WalletStatusFilter = (typeof WALLET_STATUS_FILTERS)[number];

export const WALLET_STATUS_LABELS: Record<WalletStatusFilter, string> = {
  active: "Active",
  archived: "Archived",
};

export const WALLET_HELD_AS_FILTERS = ["spendable", "set_aside"] as const;
export type WalletHeldAsFilter = (typeof WALLET_HELD_AS_FILTERS)[number];

export const WALLET_HELD_AS_LABELS: Record<WalletHeldAsFilter, string> = {
  spendable: "Spendable",
  set_aside: "Set aside",
};

export const WALLET_FILTER_KEYS = ["status", "type", "heldAs"] as const;
export type WalletFilterKey = (typeof WALLET_FILTER_KEYS)[number];

export type WalletFilterValues = Partial<Record<WalletFilterKey, string>>;

const savedIdValue = z.preprocess((value) => {
  if (typeof value === "string") {
    return value === "" ? undefined : value;
  }
  return typeof value === "number" ? String(value) : undefined;
}, z.string().optional());

/**
 * The wallets address as the URL carries it: raw filter strings so invalid
 * parameters stay visible for error recovery, plus the created-wallet marker.
 */
export const walletsSearchSchema = z.object({
  status: searchValue,
  type: searchValue,
  heldAs: searchValue,
  created: savedIdValue,
});

export type WalletsSearch = z.infer<typeof walletsSearchSchema>;

const walletFiltersSchema = z.object({
  status: z.enum(WALLET_STATUS_FILTERS).optional(),
  type: z.enum(WALLET_TYPES).optional(),
  heldAs: z.enum(WALLET_HELD_AS_FILTERS).optional(),
});

export type WalletFilters = z.infer<typeof walletFiltersSchema>;

interface WalletsViewBase {
  values: WalletFilterValues;
  hasFilters: boolean;
}

interface ValidWalletsView extends WalletsViewBase {
  state: "valid";
  filters: WalletFilters;
}

interface InvalidWalletsView extends WalletsViewBase {
  state: "invalid";
  errors: readonly string[];
  invalidKeys: ReadonlySet<WalletFilterKey>;
}

export type WalletsView = ValidWalletsView | InvalidWalletsView;

const FILTER_ERROR_MESSAGES: Record<WalletFilterKey, string> = {
  status: "Choose a valid status.",
  type: "Choose a valid type.",
  heldAs: "Choose a valid held-as option.",
};

const FILTER_FIELD_LABELS: Record<WalletFilterKey, string> = {
  status: "Status",
  type: "Type",
  heldAs: "Held as",
};

export type WalletFilterField = (typeof FILTER_FIELD_LABELS)[WalletFilterKey];

export interface WalletFilterChip {
  key: WalletFilterKey;
  field: WalletFilterField;
  value: string;
  invalid: boolean;
  without: WalletFilterValues;
}

function filterValues(search: Readonly<WalletsSearch>): WalletFilterValues {
  return Object.fromEntries(
    WALLET_FILTER_KEYS.flatMap((key) =>
      search[key] === undefined ? [] : [[key, search[key]]],
    ),
  );
}

const FILTER_VALUE_LABELS: Record<
  WalletFilterKey,
  Readonly<Record<string, string>>
> = {
  status: WALLET_STATUS_LABELS,
  type: WALLET_TYPE_LABELS,
  heldAs: WALLET_HELD_AS_LABELS,
};

function labelForValue(key: WalletFilterKey, raw: string): string {
  return FILTER_VALUE_LABELS[key][raw] ?? raw;
}

/** Parses the wallets URL parameters into validated filter rules or field errors. */
export function buildWalletsView(search: Readonly<WalletsSearch>): WalletsView {
  const values = filterValues(search);
  const hasFilters = Object.keys(values).length > 0;
  const result = walletFiltersSchema.safeParse(values);
  if (result.success) {
    return {
      state: "valid",
      values,
      hasFilters,
      filters: result.data,
    };
  }
  const errors = new Set<string>();
  const invalidKeys = new Set<WalletFilterKey>();
  for (const issue of result.error.issues) {
    const field = WALLET_FILTER_KEYS.find((key) => key === issue.path[0]);
    if (field) {
      errors.add(FILTER_ERROR_MESSAGES[field]);
      invalidKeys.add(field);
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

/** Returns filter values with one control updated; an empty value removes that filter. */
export function changeWalletFilter(
  values: Readonly<WalletFilterValues>,
  { key, value }: Readonly<{ key: WalletFilterKey; value: string }>,
): WalletFilterValues {
  const { [key]: _previous, ...rest } = values;
  return value === "" ? rest : { ...rest, [key]: value };
}

/** Filters fetched wallets in the browser according to the validated view. */
export function filterWallets(
  wallets: readonly ApiWallet[],
  view: Readonly<WalletsView>,
): ApiWallet[] {
  if (view.state === "invalid") {
    return [];
  }
  const { status, type, heldAs } = view.filters;
  return wallets.filter((wallet) => {
    if (status === "active" && wallet.archivedAt !== null) {
      return false;
    }
    if (status === "archived" && wallet.archivedAt === null) {
      return false;
    }
    if (type !== undefined && wallet.type !== type) {
      return false;
    }
    if (heldAs === "spendable" && wallet.savings) {
      return false;
    }
    if (heldAs === "set_aside" && !wallet.savings) {
      return false;
    }
    return true;
  });
}

/** Builds ordered removable chips for all active (and invalid) wallet filters. */
export function walletFilterChips(
  view: Readonly<WalletsView>,
): WalletFilterChip[] {
  const invalidKeys: ReadonlySet<WalletFilterKey> =
    view.state === "invalid" ? view.invalidKeys : new Set();
  return WALLET_FILTER_KEYS.flatMap((key) => {
    const raw = view.values[key];
    if (!raw) {
      return [];
    }
    const { [key]: _removed, ...without } = view.values;
    return [
      {
        key,
        field: FILTER_FIELD_LABELS[key],
        value: labelForValue(key, raw),
        invalid: invalidKeys.has(key),
        without,
      },
    ];
  });
}

/** Exact minor-unit sum of matching wallets' balances, or `null` when none match. */
export function matchingWalletsBalance(
  wallets: readonly ApiWallet[],
): ApiMoney | null {
  if (wallets.length === 0) {
    return null;
  }
  let sum = 0n;
  for (const wallet of wallets) {
    sum += parseApiMoney(wallet.balance);
  }
  return presentApiMoney({
    amountInMinorUnits: sum,
    currency: wallets[0].currency,
  });
}
