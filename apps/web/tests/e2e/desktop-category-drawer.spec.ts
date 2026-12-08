import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { z } from "zod";
import { createWalletThroughForm } from "./helpers/create-wallet";
import { signUpFreshUser } from "./helpers/sign-up-fresh-user";
import { isDesktop } from "./helpers/viewport";

test.setTimeout(120_000);
const ROUND_TRIP = { timeout: 20_000 };

const categoryListSchema = z.object({
  items: z.array(z.object({ id: z.string(), name: z.string() })),
});
const walletListSchema = z.object({
  items: z.array(z.object({ id: z.string(), name: z.string() })),
});

async function seedGroceriesExpense(page: Readonly<Page>, baseURL: string) {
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
      amount: { value: "85.00", currency: "THB" },
      walletId: wallet.id,
      categoryId: groceries.id,
      transactionDate: "2026-09-01",
      note: "Milk",
    },
  });
  expect(response.ok()).toBe(true);
}

test.afterEach(async ({ page }) => {
  expect(
    (await page.pageErrors({ filter: "all" })).map((error) => error.stack),
  ).toEqual([]);
});

test("desktop CategoryDrawer: New category, ?kind= default, Add child category, New parent…, and dirty-guard scrim", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "The desktop category drawer is desktop-only");
  await signUpFreshUser(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/categories");

  const header = page.getByRole("banner");
  const main = page.locator("main");
  const newButton = header.getByRole("button", { name: "New category" });
  await expect(newButton).toBeVisible();
  await expect(main.getByRole("button", { name: "New category" })).toHaveCount(
    0,
  );

  // Unfiltered defaults Kind to Expense; geometry is ~480px flush right.
  await newButton.click();
  const drawer = page.getByRole("dialog", { name: "New category" });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("radio", { name: "Expense" })).toBeChecked();
  const box = await drawer.boundingBox();
  expect(box?.width).toBeCloseTo(480, 0);
  expect(Math.round((box?.x ?? 0) + (box?.width ?? 0))).toBe(
    await page.evaluate(() =>
      Math.round(document.body.getBoundingClientRect().right),
    ),
  );

  // Short viewport keeps Cancel and Create category pinned in view.
  await page.setViewportSize({ width: 1280, height: 480 });
  await expect(drawer.getByRole("button", { name: "Cancel" })).toBeInViewport();
  await expect(
    drawer.getByRole("button", { name: "Create category" }),
  ).toBeInViewport();
  await page.setViewportSize({ width: 1280, height: 800 });

  // Untouched scrim click closes; dirty edit blocks scrim click; ✕, Cancel, Escape still close.
  await page.mouse.click(200, 400);
  await expect(drawer).toHaveCount(0);

  await newButton.click();
  await drawer.getByLabel("Name", { exact: true }).fill("Pets");
  await page.mouse.click(200, 400);
  await expect(drawer).toBeVisible();
  await drawer.getByRole("button", { name: "Close" }).click();
  await expect(drawer).toHaveCount(0);

  await newButton.click();
  await drawer.getByLabel("Name", { exact: true }).fill("Pets");
  await drawer.getByRole("button", { name: "Cancel" }).click();
  await expect(drawer).toHaveCount(0);

  await newButton.click();
  await drawer.getByLabel("Name", { exact: true }).fill("Pets");
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);

  // ?kind=income defaults Kind to Income.
  await page.goto("/categories?kind=income");
  await newButton.click();
  await expect(drawer.getByRole("radio", { name: "Income" })).toBeChecked();
  await page.keyboard.press("Escape");

  // Add child category appears on non-protected parents, omitted on Uncategorized and children.
  await page.goto("/categories");
  const table = page.getByRole("table", { name: "Categories" });
  await table.getByRole("button", { name: "Actions for Groceries" }).click();
  await expect(
    page.getByRole("menuitem", { name: "Add child category" }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");

  await table.getByRole("button", { name: "Actions for Food & Drink" }).click();
  await page.getByRole("menuitem", { name: "Add child category" }).click();
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("radio", { name: "Expense" })).toBeChecked();
  await expect(drawer.getByLabel("Parent")).toContainText("Food & Drink");
  await drawer.getByLabel("Name", { exact: true }).fill("Bakery");
  await drawer.getByRole("button", { name: "Create category" }).click();
  await expect(drawer).toHaveCount(0, ROUND_TRIP);
  await expect(table.getByRole("row", { name: /Bakery/ })).toHaveAttribute(
    "data-saved",
    "true",
  );

  // New parent… creates both parent and child, flips page if needed, and highlights the child.
  await newButton.click();
  await drawer.getByLabel("Name", { exact: true }).fill("Bubble tea");
  await drawer.getByLabel("Parent").click();
  await page.getByRole("option", { name: "New parent…" }).click();
  await drawer.getByLabel("Parent name").fill("Zebra Drinks");
  await drawer.getByRole("button", { name: "Create category" }).click();
  await expect(drawer).toHaveCount(0, ROUND_TRIP);
  await expect(table.getByRole("row", { name: /Bubble tea/ })).toHaveAttribute(
    "data-saved",
    "true",
    ROUND_TRIP,
  );
  await expect(
    table.getByRole("row", { name: /Zebra Drinks/ }),
  ).not.toHaveAttribute("data-saved", "true");

  // Uncategorized omits Add child category.
  await page.getByRole("button", { name: "Next page" }).click();
  const uncatActions = table
    .getByRole("row", { name: /Uncategorized/ })
    .first()
    .getByRole("button", { name: "Actions for Uncategorized" });
  await uncatActions.click();
  await expect(
    page.getByRole("menuitem", { name: "Add child category" }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
});

test("desktop CategoryDrawer: Edit category, filtered-out floating notice reopen, removal, and drawer mutual exclusion", {
  tag: "@matrix",
}, async ({ page, baseURL }) => {
  test.skip(!isDesktop(page), "The desktop category drawer is desktop-only");
  if (!baseURL) {
    throw new Error("The browser test has no client origin");
  }
  await signUpFreshUser(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await createWalletThroughForm(page, {
    name: "Cash",
    openingAmount: "500",
    openingDate: "2026-09-01",
  });
  await seedGroceriesExpense(page, baseURL);

  await page.goto("/categories");
  const table = page.getByRole("table", { name: "Categories" });

  // Uncategorized: read-only Name + protected Mist explanation panel.
  await page.getByRole("button", { name: "Next page" }).click();
  await table
    .getByRole("row", { name: /Uncategorized/ })
    .first()
    .getByRole("button", { name: "Uncategorized", exact: true })
    .click();
  const editDrawer = page.getByRole("dialog", { name: "Edit category" });
  await expect(editDrawer.getByLabel("Name")).toHaveAttribute("readonly", "");
  await expect(
    editDrawer.getByText("Uncategorized cannot be removed or renamed."),
  ).toBeVisible();
  await expect(
    editDrawer.getByRole("button", { name: "Save", exact: true }),
  ).toBeDisabled();
  await page.keyboard.press("Escape");

  // Parent with children: Mist explanation panel.
  await page.getByRole("button", { name: "First page" }).click();
  await table
    .getByRole("button", { name: "Food & Drink", exact: true })
    .click();
  await expect(
    editDrawer.getByText("A parent with children stays."),
  ).toBeVisible();
  await page.keyboard.press("Escape");

  // Opening inline Remove… confirm does not block scrim dismissal; only name/icon edits do.
  await table
    .getByRole("button", { name: "Coffee & snacks", exact: true })
    .click();
  await expect(
    editDrawer.getByRole("button", { name: "Save", exact: true }),
  ).toBeDisabled();
  await editDrawer.getByRole("button", { name: "Remove…" }).click();
  await expect(
    editDrawer.getByRole("button", { name: "Remove Coffee & snacks" }),
  ).toBeVisible();
  await page.mouse.click(200, 400);
  await expect(editDrawer).toHaveCount(0);

  // Removing a used category closes the drawer, refreshes table & usage, and shows message-only notice.
  await table.getByRole("button", { name: "Groceries", exact: true }).click();
  await editDrawer.getByRole("button", { name: "Remove…" }).click();
  await editDrawer.getByRole("button", { name: "Remove Groceries" }).click();
  await expect(editDrawer).toHaveCount(0, ROUND_TRIP);
  await expect(
    table.getByRole("button", { name: "Groceries", exact: true }),
  ).toHaveCount(0);
  const removalNotice = page
    .getByRole("status")
    .filter({ hasText: "Groceries removed." });
  await expect(removalNotice).toContainText("1 entry moved to Food & Drink.");
  await expect(
    removalNotice.getByRole("button", { name: "Edit category" }),
  ).toHaveCount(0);
  await expect(table.getByRole("row", { name: /Food & Drink/ })).toContainText(
    "1",
  );

  // Filtered-out saved category shows floating EntrySavedNotice with Edit category reopen action.
  await page.goto("/categories?kind=expense");
  await page
    .getByRole("banner")
    .getByRole("button", { name: "New category" })
    .click();
  const newDrawer = page.getByRole("dialog", { name: "New category" });
  await newDrawer.getByRole("radio", { name: "Income" }).click();
  await newDrawer.getByLabel("Name", { exact: true }).fill("Royalties");
  await newDrawer.getByRole("button", { name: "Create category" }).click();
  await expect(newDrawer).toHaveCount(0, ROUND_TRIP);

  const savedNotice = page.getByRole("status").filter({ hasText: "Saved." });
  await expect(savedNotice).toBeVisible();
  await savedNotice.getByRole("button", { name: "Edit category" }).click();
  await expect(editDrawer).toBeVisible();
  await expect(editDrawer.getByLabel("Name")).toHaveValue("Royalties");

  // Leaving /categories closes CategoryDrawer; on /transactions, TransactionDrawer opens cleanly
  // and inline New category… stays a centered dialog with Back and Save category.
  await page.goto("/transactions");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page
    .locator("a[href^='/transactions/new']")
    .evaluate((link: HTMLElement) => link.click());
  await expect(page.getByRole("dialog")).toHaveCount(1);
  const txDrawer = page.getByRole("dialog", { name: "New transaction" });
  await expect(txDrawer).toBeVisible();

  await txDrawer.getByLabel("Category").click();
  await page.getByRole("option", { name: "New category…" }).click();
  const inlineCreate = page.getByRole("dialog", {
    name: "New expense category",
  });
  await expect(inlineCreate).toBeVisible();
  await expect(
    inlineCreate.getByRole("button", { name: "Back" }),
  ).toBeVisible();
  await expect(
    inlineCreate.getByRole("button", { name: "Save category" }),
  ).toBeVisible();
  await inlineCreate.getByRole("button", { name: "Back" }).click();
  await page.keyboard.press("Escape");
});
