import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { z } from "zod";
import { chooseDate } from "./helpers/choose-date";
import { chooseOption } from "./helpers/choose-option";
import { createWalletThroughForm } from "./helpers/create-wallet";
import { signUpFreshUser } from "./helpers/sign-up-fresh-user";
import { isDesktop } from "./helpers/viewport";

test.setTimeout(120_000);

const itemsSchema = z.object({
  items: z.array(
    z.object({ id: z.string(), name: z.string(), kind: z.string().optional() }),
  ),
});

test.afterEach(async ({ page }) => {
  expect(
    (await page.pageErrors({ filter: "all" })).map((error) => error.stack),
  ).toEqual([]);
});

function apiUrl(path: string) {
  const apiOrigin = process.env.VITE_API_ORIGIN;
  if (!apiOrigin) {
    throw new Error("The browser test has no API origin");
  }
  return `${apiOrigin}/v1/${path}`;
}

/**
 * Cash with 25 expenses, one a day through September 2026, the nth costing
 * ฿n0.00: three pages at ten rows, with date and amount in the same order.
 * Returns Cash's id.
 */
async function seedLedger(page: Page) {
  await signUpFreshUser(page);
  await createWalletThroughForm(page, {
    name: "Cash",
    openingAmount: "10000",
    openingDate: "2026-09-01",
  });
  const headers = { origin: new URL(page.url()).origin };
  const read = async (path: string) =>
    itemsSchema.parse(
      await (await page.request.get(apiUrl(path), { headers })).json(),
    ).items;
  const cash = (await read("wallets"))[0]?.id;
  const category = (await read("categories")).find(
    (item) => item.name === "Uncategorized" && item.kind === "expense",
  )?.id;
  if (!(cash && category)) {
    throw new Error("The seeded wallet or category was not found");
  }
  for (let day = 1; day <= 25; day += 1) {
    const response = await page.request.post(apiUrl("transactions"), {
      headers: { ...headers, "idempotency-key": randomUUID() },
      data: {
        type: "expense",
        amount: { value: `${day}0.00`, currency: "THB" },
        walletId: cash,
        categoryId: category,
        transactionDate: `2026-09-${String(day).padStart(2, "0")}`,
        note: `Day ${day}`,
        tagIds: [],
      },
    });
    expect(response.ok()).toBe(true);
  }
  return cash;
}

test("a wallet's page sorts and pages its transactions, keeping the view in the address", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "Phone keeps its month sections");
  const cash = await seedLedger(page);

  const table = page.getByRole("table", { name: "Transactions" });
  const rows = table.locator("[data-transaction-row]");
  const pageLabel = page.getByText(/^Page \d+ of \d+$/);
  // With no size in the address, the table opens at ten rows.
  await page.goto(`/wallets/${cash}`);
  await expect(page.getByLabel("Rows per page")).toHaveText("10");
  await expect(pageLabel).toHaveText("Page 1 of 3");
  await expect(rows).toHaveCount(10);

  await page.goto(`/wallets/${cash}?pageSize=10`);
  await expect(
    page.getByText("1–10 of 25 transactions", { exact: true }),
  ).toBeVisible();
  await expect(pageLabel).toHaveText("Page 1 of 3");
  await expect(rows).toHaveCount(10);
  await expect(table.getByRole("columnheader", { name: "Wallet" })).toHaveCount(
    0,
  );
  await expect(rows.first()).toContainText("25 Sep 2026");

  const next = page.getByRole("button", { name: "Next page" });
  await next.click();
  await expect(page).toHaveURL(/pageSize=10&page=2$/);
  await expect(pageLabel).toHaveText("Page 2 of 3");
  await expect(rows.first()).toContainText("15 Sep 2026");

  // Sorting returns to page 1; amount reads largest first.
  const amount = table.getByRole("columnheader", { name: "Amount" });
  await amount.getByRole("button").click();
  await expect(page).toHaveURL(/pageSize=10&sort=amount&order=desc$/);
  await expect(pageLabel).toHaveText("Page 1 of 3");
  await expect(rows.first()).toContainText("−฿250.00");

  // A reload shows the same view.
  await page.getByRole("button", { name: "Last page" }).click();
  await expect(rows).toHaveCount(5);
  await page.reload();
  await expect(pageLabel).toHaveText("Page 3 of 3");
  await expect(rows.first()).toContainText("−฿50.00");

  // More rows per page returns to page 1.
  await chooseOption(page.getByLabel("Rows per page"), "25");
  await expect(pageLabel).toHaveText("Page 1 of 1");
  await expect(rows).toHaveCount(25);

  // An old link past the last page offers the way back.
  await page.goto(`/wallets/${cash}?pageSize=10&page=9`);
  await expect(
    page.getByRole("heading", { name: "Page 9 is past the end" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Go to page 3" }).click();
  await expect(pageLabel).toHaveText("Page 3 of 3");
});

test("a wallet's row menu deletes and stays on the wallet's page", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "Phone keeps its month sections");
  const cash = await seedLedger(page);

  await page.goto(`/wallets/${cash}?pageSize=10`);
  const rows = page
    .getByRole("table", { name: "Transactions" })
    .locator("[data-transaction-row]");
  const newest = rows.filter({ hasText: "25 Sep 2026" });
  await newest.getByRole("button", { name: /^Actions for/ }).click();
  await expect(page.getByRole("menuitem")).toHaveText([
    "Edit",
    "Refund",
    "Delete",
  ]);
  await page.getByRole("menuitem", { name: "Delete" }).click();
  const confirm = page.getByRole("alertdialog", {
    name: "Delete this expense?",
  });
  await confirm.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(confirm).toHaveCount(0);
  await expect(page).toHaveURL(
    new RegExp(`/wallets/${cash}\\?pageSize=10&deleted=1$`),
  );
  await expect(page.getByText("Transaction deleted.")).toBeVisible();
  await expect(
    page.getByText("1–10 of 24 transactions", { exact: true }),
  ).toBeVisible();
  await expect(newest).toHaveCount(0);
});

function createApiHelpers(page: Page) {
  const headers = { origin: new URL(page.url()).origin };
  async function read(path: string) {
    return itemsSchema.parse(
      await (await page.request.get(apiUrl(path), { headers })).json(),
    ).items;
  }
  async function post(path: string, data?: Record<string, unknown>) {
    const response = await page.request.post(apiUrl(path), {
      headers: { ...headers, "idempotency-key": randomUUID() },
      ...(data && { data }),
    });
    expect(response.ok()).toBe(true);
    return response;
  }
  async function patch(path: string, data: Record<string, unknown>) {
    const response = await page.request.patch(apiUrl(path), {
      headers,
      data,
    });
    expect(response.ok()).toBe(true);
    return response;
  }
  return { read, post, patch };
}

test("desktop wallet detail shows TitleBar, 3-card SummaryStrip, and filters by date, type, category, and tag", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(
    !isDesktop(page),
    "Desktop summary strip and filters are desktop-only",
  );
  await signUpFreshUser(page);
  await createWalletThroughForm(page, {
    name: "Cash",
    openingAmount: "10000",
    openingDate: "2026-09-01",
  });
  const { read, post } = createApiHelpers(page);
  async function postId(path: string, data: Record<string, unknown>) {
    const response = await post(path, data);
    return z.object({ id: z.string() }).parse(await response.json()).id;
  }

  const cash = (await read("wallets"))[0]?.id;
  const categories = await read("categories");
  const food = categories.find(
    (item) => item.name === "Food & Drink" && item.kind === "expense",
  )?.id;
  const uncategorizedExpense = categories.find(
    (item) => item.name === "Uncategorized" && item.kind === "expense",
  )?.id;
  const uncategorizedIncome = categories.find(
    (item) => item.name === "Uncategorized" && item.kind === "income",
  )?.id;
  if (!(cash && food && uncategorizedExpense && uncategorizedIncome)) {
    throw new Error("Seeded wallet or categories not found");
  }
  const coffeeTag = await postId("tags", { name: "Coffee" });
  const savings = await postId("wallets", {
    name: "Savings",
    type: "bank_account",
    savings: true,
    openingAmount: { value: "0.00", currency: "THB" },
    openingDate: "2026-09-01",
  });

  // 1 income (฿2,000.00), 10 expenses (฿100.00 each, 1 tagged Coffee under Food & Drink),
  // 1 refund (฿20.00), and 1 transfer (฿500.00) -> 13 rows (2 pages at pageSize=10).
  await post("transactions", {
    type: "income",
    amount: { value: "2000.00", currency: "THB" },
    walletId: cash,
    categoryId: uncategorizedIncome,
    transactionDate: "2026-09-01",
    note: "Allowance",
    tagIds: [],
  });
  let firstExpense = "";
  for (let day = 2; day <= 11; day += 1) {
    const id = await postId("transactions", {
      type: "expense",
      amount: { value: "100.00", currency: "THB" },
      walletId: cash,
      categoryId: day === 11 ? food : uncategorizedExpense,
      transactionDate: `2026-09-${String(day).padStart(2, "0")}`,
      note: day === 11 ? "Morning coffee" : `Day ${day}`,
      tagIds: day === 11 ? [coffeeTag] : [],
    });
    if (day === 2) {
      firstExpense = id;
    }
  }
  await post("transactions", {
    type: "refund",
    amount: { value: "20.00", currency: "THB" },
    walletId: cash,
    refundOfTransactionId: firstExpense,
    transactionDate: "2026-09-12",
    note: "",
  });
  await post("transactions", {
    type: "transfer",
    amount: { value: "500.00", currency: "THB" },
    walletId: cash,
    destinationWalletId: savings,
    transactionDate: "2026-09-13",
    note: "",
  });

  await page.goto(`/wallets/${cash}`);
  await expect(
    page.getByRole("link", { name: "Back to Wallets" }),
  ).toHaveAttribute("href", "/wallets");
  await expect(
    page.getByRole("heading", { level: 1, name: "Cash" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Manage" })).toHaveAttribute(
    "href",
    `/wallets/${cash}/manage`,
  );

  // Current balance: 10000 + 2000 - 1000 + 20 - 500 = ฿10,520.00
  const balanceCard = page.getByRole("region", { name: "Current balance" });
  const incomeCard = page.getByRole("region", { name: "Income" });
  const expensesCard = page.getByRole("region", { name: "Net expenses" });
  await expect(balanceCard).toContainText("฿10,520.00");
  await expect(balanceCard).toContainText("Cash · Spendable");
  await expect(incomeCard).toContainText("฿2,000.00");
  await expect(incomeCard).toContainText("1 entry");
  await expect(expensesCard).toContainText("฿980.00");
  await expect(expensesCard).toContainText("10 expenses · 1 refund");

  // Transfer rows stay single-line ("Transfer · To X") so they match expense/income row height.
  const initialTable = page.getByRole("table", { name: "Transactions" });
  const initialRows = initialTable.locator("[data-transaction-row]");
  const transferRow = initialRows.filter({
    has: page.getByRole("link", { name: "Transfer · To Savings" }),
  });
  const expenseRow = initialRows.filter({ hasText: "Food & Drink" });
  await expect(transferRow).toBeVisible();
  const [transferBox, expenseBox] = await Promise.all([
    transferRow.boundingBox(),
    expenseRow.boundingBox(),
  ]);
  expect(
    Math.abs((transferBox?.height ?? 0) - (expenseBox?.height ?? 0)),
  ).toBeLessThanOrEqual(1);

  // SummaryStrip remains invariant across pages.
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page).toHaveURL(/page=2$/);
  await expect(incomeCard).toContainText("฿2,000.00");
  await expect(expensesCard).toContainText("฿980.00");

  // Open Filters popover: Wallet filter is omitted; filters reset page to 1.
  const filters = page.getByRole("button", { name: /^Filters/ });
  await filters.click();
  const bar = page.getByRole("search", { name: "Filter transactions" });
  await expect(bar.getByLabel("Wallet", { exact: true })).toHaveCount(0);

  await chooseDate(bar.getByLabel("From", { exact: true }), "2026-09-10");
  await expect(page).toHaveURL(
    new RegExp(`/wallets/${cash}\\?from=2026-09-10$`),
  );
  await chooseOption(bar.getByLabel("Type", { exact: true }), "Expense");
  await chooseOption(
    bar.getByLabel("Category", { exact: true }),
    "Food & Drink",
  );
  await expect(filters).toHaveText("Filters · 3");
  await page.keyboard.press("Escape");

  // The shared Tags button sits directly before Filters and counts only tags.
  const tags = page.getByRole("button", { name: /^Tags/ });
  const [tagsBox, filtersBox] = await Promise.all([
    tags.boundingBox(),
    filters.boundingBox(),
  ]);
  if (!(tagsBox && filtersBox)) {
    throw new Error("The toolbar buttons have no box");
  }
  expect(Math.abs(tagsBox.y - filtersBox.y)).toBeLessThanOrEqual(1);
  expect(filtersBox.x - (tagsBox.x + tagsBox.width)).toBeLessThan(16);
  await tags.click();
  await page.getByRole("option", { name: "Coffee" }).click();
  await expect(tags).toHaveText("Tags · 1");
  await expect(filters).toHaveText("Filters · 3");
  await page.keyboard.press("Escape");

  const table = page.getByRole("table", { name: "Transactions" });
  const rows = table.locator("[data-transaction-row]");
  await expect(rows).toHaveCount(1);
  // Current balance stays live while Income and Net expenses reflect active filters.
  await expect(balanceCard).toContainText("฿10,520.00");
  await expect(incomeCard).toContainText("฿0.00");
  await expect(incomeCard).toContainText("0 entries");
  await expect(expensesCard).toContainText("฿100.00");
  await expect(expensesCard).toContainText("1 expense");

  // Removable chips and Clear all.
  const chips = page.getByRole("list", { name: "Active filters" });
  await expect(chips.getByRole("listitem")).toHaveCount(4);
  await page
    .getByRole("button", { name: "Remove type filter: Expense" })
    .click();
  await expect(chips.getByRole("listitem")).toHaveCount(3);
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(chips).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/wallets/${cash}$`));

  // Clicking a row Tag chip filters this Wallet in place.
  await page
    .getByRole("link", { name: "Show transactions tagged Coffee" })
    .click();
  await expect(page).toHaveURL(
    new RegExp(`/wallets/${cash}\\?tagId=.*${coffeeTag}`),
  );
  await expect(rows).toHaveCount(1);
  await expect(tags).toHaveText("Tags · 1");
  await expect(filters).toHaveText("Filters");
});

test("desktop wallet detail covers empty, filtered-empty, invalid filters, archived savings, and phone URL resilience", {
  tag: "@matrix",
}, async ({ page }) => {
  await signUpFreshUser(page);
  await createWalletThroughForm(page, {
    name: "Cash",
    openingAmount: "500",
    openingDate: "2026-09-01",
  });
  const { read, post, patch } = createApiHelpers(page);
  const cash = (await read("wallets"))[0]?.id;
  const uncategorizedExpense = (await read("categories")).find(
    (item) => item.name === "Uncategorized" && item.kind === "expense",
  )?.id;
  if (!(cash && uncategorizedExpense)) {
    throw new Error("Seeded wallet or category not found");
  }

  if (!isDesktop(page)) {
    // Phone viewport ignores desktop filters cleanly without errors.
    await post("transactions", {
      type: "expense",
      amount: { value: "50.00", currency: "THB" },
      walletId: cash,
      categoryId: uncategorizedExpense,
      transactionDate: "2026-09-02",
      note: "Lunch",
      tagIds: [],
    });
    await page.goto(`/wallets/${cash}?type=income&from=bogus`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Cash" }),
    ).toBeVisible();
    await expect(page.getByText("Lunch")).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
    return;
  }

  // 1. Unfiltered empty wallet: SummaryStrip visible + "No transactions yet", no table/toolbar.
  await page.goto(`/wallets/${cash}`);
  await expect(
    page.getByRole("region", { name: "Current balance" }),
  ).toContainText("฿500.00");
  await expect(page.getByRole("region", { name: "Income" })).toContainText(
    "฿0.00",
  );
  await expect(
    page.getByRole("region", { name: "Net expenses" }),
  ).toContainText("฿0.00");
  await expect(page.getByText("No transactions yet")).toBeVisible();
  await expect(page.getByRole("table", { name: "Transactions" })).toHaveCount(
    0,
  );
  await expect(page.getByRole("button", { name: /^Filters/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Tags/ })).toHaveCount(0);

  // Seed one expense for filtered-empty and invalid-filter checks.
  await post("transactions", {
    type: "expense",
    amount: { value: "50.00", currency: "THB" },
    walletId: cash,
    categoryId: uncategorizedExpense,
    transactionDate: "2026-09-02",
    note: "Lunch",
    tagIds: [],
  });

  // 2. Filtered empty keeps SummaryStrip + TableCard + Clear filters (preserving table settings).
  await page.goto(
    `/wallets/${cash}?type=income&sort=amount&order=asc&pageSize=25`,
  );
  await expect(
    page.getByRole("region", { name: "Current balance" }),
  ).toContainText("฿450.00");
  await expect(page.getByRole("region", { name: "Income" })).toContainText(
    "฿0.00",
  );
  const noMatch = page.getByRole("region", {
    name: "No matching transactions",
  });
  await expect(noMatch).toBeVisible();
  await noMatch.getByRole("link", { name: "Clear filters" }).click();
  await expect(page.getByRole("table", { name: "Transactions" })).toBeVisible();
  expect(Object.fromEntries(new URL(page.url()).searchParams)).toEqual({
    sort: "amount",
    order: "asc",
    pageSize: "25",
  });

  // 3. Invalid filter keeps Current balance live, shows "—" on Income/Net expenses, and keeps Filters/Columns reachable.
  await page.goto(`/wallets/${cash}?from=bogus`);
  await expect(
    page.getByRole("region", { name: "Current balance" }),
  ).toContainText("฿450.00");
  await expect(page.getByRole("region", { name: "Income" })).toContainText("—");
  await expect(
    page.getByRole("region", { name: "Net expenses" }),
  ).toContainText("—");
  await expect(page.getByRole("alert")).toHaveText("Choose a valid From date.");
  await expect(page.getByRole("button", { name: /^Filters/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Tags/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Columns" })).toBeVisible();

  // 4. Archived Savings wallet shows quiet "· Archived" caption without an extra alert banner.
  const archiveRes = await post("wallets", {
    name: "Old Vault",
    type: "bank_account",
    savings: true,
    openingAmount: { value: "3000.00", currency: "THB" },
    openingDate: "2026-09-01",
  });
  const vaultId = z
    .object({ id: z.string() })
    .parse(await archiveRes.json()).id;
  await patch(`wallets/${vaultId}`, { archived: true });
  await page.goto(`/wallets/${vaultId}`);
  const vaultBalance = page.getByRole("region", { name: "Current balance" });
  await expect(vaultBalance).toContainText("฿3,000.00");
  await expect(vaultBalance).toContainText("Bank account · Savings · Archived");
  await expect(page.getByRole("alert")).toHaveCount(0);
});
