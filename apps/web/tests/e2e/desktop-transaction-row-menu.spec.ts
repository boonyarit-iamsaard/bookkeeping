import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { z } from "zod";
import { createWalletThroughForm } from "./helpers/create-wallet";
import { signUpFreshUser } from "./helpers/sign-up-fresh-user";
import { isDesktop } from "./helpers/viewport";

test.setTimeout(120_000);

const itemsSchema = z.object({
  items: z.array(
    z.object({ id: z.string(), name: z.string(), kind: z.string().optional() }),
  ),
});
const idSchema = z.object({ id: z.string() });

test.afterEach(async ({ page }) => {
  expect(
    (await page.pageErrors({ filter: "all" })).map((error) => error.stack),
  ).toEqual([]);
});

/**
 * Cash with a 80.00 expense, a 60.00 expense refunded in full, 500.00 income,
 * and one more expense for each of `extraExpenses`. Returns Cash's id.
 */
async function seedLedger(page: Page, extraExpenses: readonly string[] = []) {
  await signUpFreshUser(page);
  await createWalletThroughForm(page, {
    name: "Cash",
    openingAmount: "1000",
    openingDate: "2026-09-01",
  });
  const apiOrigin = process.env.VITE_API_ORIGIN;
  const headers = { origin: new URL(page.url()).origin };
  const read = async (path: string) =>
    itemsSchema.parse(
      await (
        await page.request.get(`${apiOrigin}/v1/${path}`, { headers })
      ).json(),
    ).items;
  const post = async (data: object) => {
    const response = await page.request.post(`${apiOrigin}/v1/transactions`, {
      headers: { ...headers, "idempotency-key": randomUUID() },
      data,
    });
    expect(response.ok()).toBe(true);
    return idSchema.parse(await response.json()).id;
  };
  const cash = (await read("wallets")).find((wallet) => wallet.name === "Cash");
  const categories = await read("categories");
  const uncategorized = (kind: string) =>
    categories.find(
      (item) => item.name === "Uncategorized" && item.kind === kind,
    );
  if (!(cash && uncategorized("expense") && uncategorized("income"))) {
    throw new Error("The seeded wallet or category was not found");
  }
  const amount = (value: string) => ({ value, currency: "THB" });
  const common = { walletId: cash.id, note: "", tagIds: [] };
  await post({
    ...common,
    type: "expense",
    amount: amount("80.00"),
    categoryId: uncategorized("expense")?.id,
    transactionDate: "2026-09-10",
  });
  const refunded = await post({
    ...common,
    type: "expense",
    amount: amount("60.00"),
    categoryId: uncategorized("expense")?.id,
    transactionDate: "2026-09-11",
  });
  await post({
    walletId: cash.id,
    note: "",
    type: "refund",
    amount: amount("60.00"),
    refundOfTransactionId: refunded,
    transactionDate: "2026-09-12",
  });
  await post({
    ...common,
    type: "income",
    amount: amount("500.00"),
    categoryId: uncategorized("income")?.id,
    transactionDate: "2026-09-13",
  });
  for (const value of extraExpenses) {
    await post({
      ...common,
      type: "expense",
      amount: amount(value),
      categoryId: uncategorized("expense")?.id,
      transactionDate: "2026-09-14",
    });
  }
  return cash.id;
}

test("desktop history's row menu links to Edit and Refund and deletes in place", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "The row menu is desktop-only");
  await seedLedger(page);
  await page.goto("/transactions");
  const rows = page.locator("[data-transaction-row]");
  const row = (text: string) => rows.filter({ hasText: text });
  const menu = (text: string) =>
    row(text).getByRole("button", { name: /^Actions for/ });
  const items = page.getByRole("menuitem");

  // The menu works from the keyboard, and Escape returns focus to its button.
  await menu("80.00").focus();
  await page.keyboard.press("Enter");
  await expect(items.first()).toBeVisible();
  await expect(items).toHaveText(["Edit", "Refund", "Delete"]);
  await page.keyboard.press("Escape");
  await expect(items).toHaveCount(0);
  await expect(menu("80.00")).toBeFocused();

  // Edit is a link: a modified click opens the Correction page in a new tab.
  await menu("80.00").click();
  const [tab] = await Promise.all([
    page.context().waitForEvent("page"),
    page
      .getByRole("menuitem", { name: "Edit" })
      .click({ modifiers: ["ControlOrMeta"] }),
  ]);
  await expect(tab).toHaveURL(/\/transactions\/[0-9a-f-]+\/edit\?origin=/);
  await tab.close();
  await expect(page).toHaveURL(/\/transactions$/);

  // Edit opens the Correction page, and Save returns to history with the row lit.
  await page.keyboard.press("Escape");
  await menu("80.00").click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  await expect(page).toHaveURL(/\/transactions\/[0-9a-f-]+\/edit\?origin=/);
  await expect(
    page.getByRole("heading", { name: "Edit expense", level: 1 }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const main = page.locator("main");
  await main.getByLabel("Amount").fill("70");
  await main.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/\/transactions\?created=[0-9a-f-]+$/);
  await expect(row("70.00")).toHaveAttribute("data-saved", "true");
  await expect(row("80.00")).toHaveCount(0);

  // Refund opens the Refund page, and Save returns with the refund lit.
  await menu("70.00").click();
  await page.getByRole("menuitem", { name: "Refund" }).click();
  await expect(page).toHaveURL(/\/transactions\/[0-9a-f-]+\/refund\?origin=/);
  await main.getByLabel("Amount").fill("10");
  await main.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/\/transactions\?created=[0-9a-f-]+$/);
  await expect(row("10.00").filter({ hasText: "Refund" })).toHaveAttribute(
    "data-saved",
    "true",
  );

  // A fully refunded expense offers no Refund, and cannot be deleted.
  await row("60.00")
    .filter({ hasNotText: "Refund" })
    .getByRole("button", { name: /^Actions for/ })
    .click();
  await expect(items).toHaveText(["Edit", "Delete"]);
  await page.getByRole("menuitem", { name: "Delete" }).click();
  const refused = page.getByRole("alertdialog", {
    name: "Delete this expense?",
  });
  await expect(refused).toContainText(
    "will leave the list and the wallet balance",
  );
  await refused.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(refused).toContainText("This expense has linked refunds");
  await refused.getByRole("button", { name: "Keep it" }).click();
  await expect(refused).toHaveCount(0);
  await expect(row("60.00")).toHaveCount(2);

  // Delete asks first, then the row leaves the table.
  await menu("500.00").click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  const confirm = page.getByRole("alertdialog", {
    name: "Delete this income?",
  });
  await confirm.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(confirm).toHaveCount(0);
  await expect(page.getByText("Transaction deleted.")).toBeVisible();
  await expect(row("500.00")).toHaveCount(0);
});

test("desktop row menu returns keep the history page, filters and sort", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "The row menu is desktop-only");
  // Ten expenses from 101.00 up fill page 1 of expenses by amount, high first.
  const cashId = await seedLedger(
    page,
    Array.from({ length: 10 }, (_, index) => `${101 + index}.00`),
  );
  await page.goto("/transactions?type=expense&sort=amount&order=desc&page=2");
  const rows = page.locator("[data-transaction-row]");
  const row = (text: string) => rows.filter({ hasText: text });
  const menu = (text: string) =>
    row(text).getByRole("button", { name: /^Actions for/ });
  const main = page.locator("main");
  const save = main.getByRole("button", { name: "Save", exact: true });
  const expectKeptPage = (created: boolean) => {
    const url = new URL(page.url());
    expect(url.pathname).toBe("/transactions");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      type: "expense",
      sort: "amount",
      order: "desc",
      page: "2",
    });
    expect(url.searchParams.has("created")).toBe(created);
  };

  // Cancel and Back both return to the same page without a highlight.
  await menu("80.00").click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  await main.getByRole("link", { name: "Cancel" }).click();
  await expect(row("80.00")).toBeVisible();
  expectKeptPage(false);
  await menu("80.00").click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  await main.getByRole("link", { name: "Back to transactions" }).click();
  await expect(row("80.00")).toBeVisible();
  expectKeptPage(false);

  // Save returns to the same page and lights the saved row.
  await menu("80.00").click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  await main.getByLabel("Amount").fill("70");
  await save.click();
  await expect(row("70.00")).toHaveAttribute("data-saved", "true");
  expectKeptPage(true);

  // A save that moves the row off this page says so and links to it.
  await menu("70.00").click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  await main.getByLabel("Amount").fill("900");
  await save.click();
  const notice = page.getByRole("status").filter({ hasText: "Saved." });
  await expect(notice).toContainText("It’s now outside this page or filter.");
  expectKeptPage(true);
  await expect(row("900.00")).toHaveCount(0);
  await notice.getByRole("link", { name: "View transaction" }).click();
  await expect(page).toHaveURL(/\/transactions\/[0-9a-f-]+$/);

  // A wallet page's row menu returns to that wallet page.
  await page.goto(`/wallets/${cashId}`);
  await menu("101.00").click();
  await page.getByRole("menuitem", { name: "Refund" }).click();
  await main.getByLabel("Amount").fill("1");
  await save.click();
  await expect(page).toHaveURL(
    new RegExp(`/wallets/${cashId}\\?created=[0-9a-f-]+$`),
  );
  await expect(page.locator("[data-saved]")).toContainText("Refund");
});
