import { describe, expect, test } from "vitest";
import type { components } from "@/core/api/openapi.gen";
import {
  buildWalletsView,
  changeWalletFilter,
  filterWallets,
  matchingWalletsBalance,
  walletFilterChips,
  walletsSearchSchema,
} from "./wallet-filters";

type ApiWallet = components["schemas"]["Wallet"];

function makeWallet(
  overrides: Readonly<Partial<ApiWallet>> & Pick<ApiWallet, "id" | "name">,
): ApiWallet {
  return {
    type: "cash",
    currency: "THB",
    openingAmount: { value: "0.00", currency: "THB" },
    openingDate: "2026-09-01",
    archivedAt: null,
    savings: false,
    balance: { value: "100.00", currency: "THB" },
    ...overrides,
  };
}

describe("wallets search schema", () => {
  test("keeps text filter values and created id, dropping empty and unrelated params", () => {
    expect(
      walletsSearchSchema.parse({
        status: "active",
        type: "bank_account",
        heldAs: "",
        created: "w-1",
        unrelated: "x",
      }),
    ).toEqual({
      status: "active",
      type: "bank_account",
      created: "w-1",
    });
  });

  test("preserves numeric-like invalid strings and marks repeated params invalid", () => {
    expect(walletsSearchSchema.parse({ status: 7 })).toEqual({ status: "7" });
    expect(
      walletsSearchSchema.parse({
        type: ["cash", "e_wallet"],
        created: ["a", "b"],
      }),
    ).toEqual({ type: "invalid" });
  });
});

describe("buildWalletsView", () => {
  test("treats empty search as valid with no filters", () => {
    expect(buildWalletsView({})).toEqual({
      state: "valid",
      values: {},
      hasFilters: false,
      filters: {},
    });
  });

  test("ignores created when determining hasFilters", () => {
    expect(buildWalletsView({ created: "w-1" })).toEqual({
      state: "valid",
      values: {},
      hasFilters: false,
      filters: {},
    });
  });

  test("accepts valid status, type, and heldAs filters", () => {
    expect(
      buildWalletsView({
        status: "archived",
        type: "e_wallet",
        heldAs: "set_aside",
      }),
    ).toEqual({
      state: "valid",
      values: {
        status: "archived",
        type: "e_wallet",
        heldAs: "set_aside",
      },
      hasFilters: true,
      filters: {
        status: "archived",
        type: "e_wallet",
        heldAs: "set_aside",
      },
    });
  });

  test("reports invalid filter fields and keeps raw values", () => {
    const view = buildWalletsView({
      status: "bogus",
      type: "cash",
      heldAs: "7",
    });
    expect(view).toMatchObject({
      state: "invalid",
      values: { status: "bogus", type: "cash", heldAs: "7" },
      hasFilters: true,
      errors: ["Choose a valid status.", "Choose a valid held-as option."],
    });
    expect(view.state === "invalid" && [...view.invalidKeys]).toEqual([
      "status",
      "heldAs",
    ]);
  });
});

describe("changeWalletFilter", () => {
  test("replaces a filter value and removes it when empty", () => {
    const start = { status: "active", type: "cash" };
    expect(
      changeWalletFilter(start, { key: "heldAs", value: "set_aside" }),
    ).toEqual({
      status: "active",
      type: "cash",
      heldAs: "set_aside",
    });
    expect(changeWalletFilter(start, { key: "status", value: "" })).toEqual({
      type: "cash",
    });
  });
});

describe("filterWallets", () => {
  const wallets: readonly ApiWallet[] = [
    makeWallet({ id: "1", name: "Cash", type: "cash", savings: false }),
    makeWallet({
      id: "2",
      name: "Emergency",
      type: "bank_account",
      savings: true,
    }),
    makeWallet({
      id: "3",
      name: "Old card",
      type: "bank_account",
      savings: false,
      archivedAt: "2026-10-01T00:00:00Z",
    }),
    makeWallet({
      id: "4",
      name: "Old stash",
      type: "e_wallet",
      savings: true,
      archivedAt: "2026-10-02T00:00:00Z",
    }),
  ];

  test("returns all wallets when unfiltered and none when invalid", () => {
    expect(filterWallets(wallets, buildWalletsView({}))).toHaveLength(4);
    expect(
      filterWallets(wallets, buildWalletsView({ status: "bogus" })),
    ).toEqual([]);
  });

  test("filters by status, type, and heldAs", () => {
    expect(
      filterWallets(wallets, buildWalletsView({ status: "active" })).map(
        (w) => w.id,
      ),
    ).toEqual(["1", "2"]);
    expect(
      filterWallets(wallets, buildWalletsView({ status: "archived" })).map(
        (w) => w.id,
      ),
    ).toEqual(["3", "4"]);
    expect(
      filterWallets(wallets, buildWalletsView({ type: "bank_account" })).map(
        (w) => w.id,
      ),
    ).toEqual(["2", "3"]);
    expect(
      filterWallets(wallets, buildWalletsView({ heldAs: "set_aside" })).map(
        (w) => w.id,
      ),
    ).toEqual(["2", "4"]);
    expect(
      filterWallets(
        wallets,
        buildWalletsView({
          status: "active",
          type: "bank_account",
          heldAs: "set_aside",
        }),
      ).map((w) => w.id),
    ).toEqual(["2"]);
  });
});

describe("walletFilterChips", () => {
  test("produces ordered chips with labels, invalid markers, and without payloads", () => {
    const chips = walletFilterChips(
      buildWalletsView({
        heldAs: "spendable",
        type: "bank_account",
        status: "bogus",
      }),
    );
    expect(chips).toEqual([
      {
        key: "status",
        field: "Status",
        value: "bogus",
        invalid: true,
        without: { type: "bank_account", heldAs: "spendable" },
      },
      {
        key: "type",
        field: "Type",
        value: "Bank account",
        invalid: false,
        without: { status: "bogus", heldAs: "spendable" },
      },
      {
        key: "heldAs",
        field: "Held as",
        value: "Spendable",
        invalid: false,
        without: { status: "bogus", type: "bank_account" },
      },
    ]);
  });
});

describe("matchingWalletsBalance", () => {
  test("returns null when no wallets match and exact signed sum otherwise", () => {
    expect(matchingWalletsBalance([])).toBeNull();
    expect(
      matchingWalletsBalance([
        makeWallet({
          id: "1",
          name: "Cash",
          balance: { value: "1234.50", currency: "THB" },
        }),
        makeWallet({
          id: "2",
          name: "Overdrawn",
          balance: { value: "-234.25", currency: "THB" },
        }),
      ]),
    ).toEqual({ value: "1000.25", currency: "THB" });
  });
});
