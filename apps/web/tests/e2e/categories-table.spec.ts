import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { z } from "zod";
import { chooseOption } from "./helpers/choose-option";
import { createWalletThroughForm } from "./helpers/create-wallet";
import { signUpFreshUser } from "./helpers/sign-up-fresh-user";
import { isDesktop } from "./helpers/viewport";

test.setTimeout(120_000);

const categoryListSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      kind: z.string(),
      parentId: z.string().nullable(),
    }),
  ),
});

const walletListSchema = z.object({
  items: z.array(z.object({ id: z.string(), name: z.string() })),
});

async function seedGroceriesTransaction(page: Page, baseURL: string) {
  const apiOrigin = process.env.VITE_API_ORIGIN;
  if (!apiOrigin) {
    throw new Error("The browser test has no API origin");
  }
  const headers = { origin: baseURL };
  const wallets = walletListSchema.parse(
    await (
      await page.request.get(`${apiOrigin}/v1/wallets`, { headers })
    ).json(),
  ).items;
  const categories = categoryListSchema.parse(
    await (
      await page.request.get(`${apiOrigin}/v1/categories`, { headers })
    ).json(),
  ).items;
  const wallet = wallets[0];
  const groceries = categories.find((item) => item.name === "Groceries");
  if (!wallet || !groceries) {
    throw new Error("Seeded wallet or Groceries category not found");
  }
  const response = await page.request.post(`${apiOrigin}/v1/transactions`, {
    headers: { ...headers, "idempotency-key": randomUUID() },
    data: {
      type: "expense",
      amount: { value: "120.00", currency: "THB" },
      walletId: wallet.id,
      categoryId: groceries.id,
      transactionDate: "2026-09-01",
      note: "Weekly groceries",
    },
  });
  expect(response.ok()).toBe(true);
  return groceries.id;
}

test.afterEach(async ({ page }) => {
  expect(
    (await page.pageErrors({ filter: "all" })).map((error) => error.stack),
  ).toEqual([]);
});

test("Categories renders a single unified table with icon tiles, Protected pill, default order, sorting, and column persistence", {
  tag: "@matrix",
}, async ({ page, baseURL }) => {
  test.skip(!isDesktop(page), "Phone keeps its lists");
  if (!baseURL) {
    throw new Error("The browser test has no client origin");
  }
  await signUpFreshUser(page);
  await createWalletThroughForm(page, {
    name: "Cash",
    openingAmount: "500",
    openingDate: "2026-09-01",
  });
  const groceriesId = await seedGroceriesTransaction(page, baseURL);

  await page.goto("/categories");
  await expect(
    page.getByRole("heading", { name: "Categories", level: 1 }),
  ).toBeVisible();

  // No SummaryStrip on Categories; goes straight from title bar into one TableCard.
  await expect(page.locator("[data-slot=summary-strip]")).toHaveCount(0);

  const table = page.getByRole("table", { name: "Categories" });
  await expect(table.getByRole("columnheader")).toHaveText([
    "Category",
    "Kind",
    "Entries",
    "Actions",
  ]);

  // Show all 23 parent groups (46 categories) to verify default Expense-then-Income order.
  await chooseOption(page.getByLabel("Rows per page"), "50");
  await expect(page.getByText("46 categories").last()).toBeVisible();

  const rowButtons = table.locator("[data-category-row]");
  const allNames = await rowButtons.allTextContents();
  const expenseUncat = allNames.indexOf("Uncategorized");
  const bonus = allNames.indexOf("Bonus");
  const incomeUncat = allNames.lastIndexOf("Uncategorized");
  expect(expenseUncat).toBeGreaterThan(-1);
  expect(bonus).toBe(expenseUncat + 1);
  expect(incomeUncat).toBe(allNames.length - 1);

  // Colored icon tiles and Protected pill on Uncategorized.
  const groceriesRow = table.getByRole("row", { name: /Groceries/ });
  await expect(groceriesRow.locator("[data-hue]")).toBeVisible();
  await expect(groceriesRow).toContainText("Expense");
  await expect(groceriesRow).toContainText("1");

  const uncatRow = table
    .getByRole("row", { name: /Uncategorized/ })
    .filter({ hasText: "Expense" });
  await expect(uncatRow.getByText("Protected")).toBeVisible();
  await expect(uncatRow.locator("[data-hue='neutral']")).toBeVisible();

  // Child is indented beneath its parent.
  const parentBox = await table
    .getByRole("button", { name: "Food & Drink", exact: true })
    .boundingBox();
  const childBox = await table
    .getByRole("button", { name: "Groceries", exact: true })
    .boundingBox();
  expect(parentBox).not.toBeNull();
  expect(childBox).not.toBeNull();
  if (parentBox && childBox) {
    expect(childBox.x).toBeGreaterThan(parentBox.x);
  }

  // Sort by Entries (numeric defaults to descending first) and Kind.
  await table.getByRole("button", { name: "Entries", exact: true }).click();
  await expect(
    table.getByRole("columnheader", { name: "Entries" }),
  ).toHaveAttribute("aria-sort", "descending");
  await table.getByRole("button", { name: "Kind", exact: true }).click();
  await expect(
    table.getByRole("columnheader", { name: "Kind" }),
  ).toHaveAttribute("aria-sort", "ascending");

  // Columns menu: Category is locked visible; hiding Kind and Entries persists across reload.
  await page.getByRole("button", { name: "Columns" }).click();
  const menu = page.getByRole("menu");
  const categoryToggle = menu.getByRole("menuitemcheckbox", {
    name: "Category",
  });
  await expect(categoryToggle).toBeChecked();
  await expect(categoryToggle).toBeDisabled();
  await menu.getByRole("menuitemcheckbox", { name: "Kind" }).click();
  await menu.getByRole("menuitemcheckbox", { name: "Entries" }).click();
  await page.keyboard.press("Escape");

  await expect(table.getByRole("columnheader")).toHaveText([
    "Category",
    "Actions",
  ]);
  await page.reload();
  await expect(
    page.getByRole("table", { name: "Categories" }).getByRole("columnheader"),
  ).toHaveText(["Category", "Actions"]);

  // Sticky header stays positioned sticky.
  const position = await page
    .getByRole("table", { name: "Categories" })
    .locator("thead")
    .evaluate((el) => getComputedStyle(el).position);
  expect(position).toBe("sticky");

  // Row click opens Edit category.
  await page
    .getByRole("table", { name: "Categories" })
    .getByRole("button", { name: "Groceries", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Edit category" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");

  // Row actions menu View transactions navigates to /transactions?categoryId=<id>.
  await page
    .getByRole("table", { name: "Categories" })
    .getByRole("button", { name: "Actions for Groceries" })
    .click();
  await page.getByRole("menuitem", { name: "View transactions" }).click();
  await expect(page).toHaveURL(
    new RegExp(`/transactions\\?categoryId=${groceriesId}$`),
  );
});

test("Categories filters by Kind and tree-aware Usage, recovers from invalid URLs, and paginates by parent group", {
  tag: "@matrix",
}, async ({ page, baseURL }) => {
  test.skip(!isDesktop(page), "Phone keeps its lists");
  if (!baseURL) {
    throw new Error("The browser test has no client origin");
  }
  await signUpFreshUser(page);
  await createWalletThroughForm(page, {
    name: "Cash",
    openingAmount: "500",
    openingDate: "2026-09-01",
  });
  await seedGroceriesTransaction(page, baseURL);

  await page.goto("/categories");
  const table = page.getByRole("table", { name: "Categories" });

  // Default pagination: 10 parent groups per page across 23 parents = 3 pages.
  await expect(page.getByText("46 categories").last()).toBeVisible();
  await expect(page.getByText("Page 1 of 3")).toBeVisible();
  // Food & Drink (5th Expense parent) and all 4 of its children sit together on Page 1.
  await expect(
    table.getByRole("button", { name: "Food & Drink", exact: true }),
  ).toBeVisible();
  await expect(
    table.getByRole("button", { name: "Restaurants", exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByText("Page 2 of 3")).toBeVisible();
  // Parent-group pagination never leaves orphaned children from Page 1 on Page 2.
  await expect(
    table.getByRole("button", { name: "Restaurants", exact: true }),
  ).toHaveCount(0);

  // Filtering resets to Page 1.
  await page.getByRole("button", { name: /^Filters/ }).click();
  const filterSearch = page.getByRole("search", { name: "Filter categories" });
  await chooseOption(filterSearch.getByLabel("Kind"), "Expense");
  await chooseOption(filterSearch.getByLabel("Usage"), "Used");
  await page.keyboard.press("Escape");

  await expect(page).toHaveURL(/\/categories\?kind=expense&usage=used$/);
  await expect(page.getByText("Page 1 of 1")).toBeVisible();
  await expect(page.getByText("2 of 46 categories")).toBeVisible();
  // Food & Drink (0 direct entries) stays visible because Groceries has 1 entry; unused siblings stay hidden.
  await expect(
    table.getByRole("button", { name: "Food & Drink", exact: true }),
  ).toBeVisible();
  await expect(
    table.getByRole("button", { name: "Groceries", exact: true }),
  ).toBeVisible();
  await expect(
    table.getByRole("button", { name: "Restaurants", exact: true }),
  ).toHaveCount(0);

  // Two active chips + Clear all.
  await expect(
    page.getByRole("button", { name: "Remove kind filter: Expense" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Remove usage filter: Used" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(page).toHaveURL(/\/categories$/);

  // Usage=unused keeps Food & Drink with its 3 unused children, hiding Groceries.
  await page.goto("/categories?usage=unused");
  await expect(
    table.getByRole("button", { name: "Food & Drink", exact: true }),
  ).toBeVisible();
  await expect(
    table.getByRole("button", { name: "Restaurants", exact: true }),
  ).toBeVisible();
  await expect(
    table.getByRole("button", { name: "Groceries", exact: true }),
  ).toHaveCount(0);

  // Invalid URL values render invalid chips + recovery Clear filters link.
  await page.goto("/categories?kind=bogus&usage=nope");
  await expect(page.getByText("Choose a valid kind.")).toBeVisible();
  await expect(page.getByText("Choose a valid usage.")).toBeVisible();
  await page.getByRole("link", { name: "Clear filters" }).click();
  await expect(page).toHaveURL(/\/categories$/);
  await expect(page.getByText("46 categories").last()).toBeVisible();
});
