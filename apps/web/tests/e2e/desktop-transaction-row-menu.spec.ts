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

test("desktop history's rows open the Correction page, and the row menu offers Refund and deletes in place", {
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

  // Opening an expense menu renders a fixed Refund slot while checking allowance so Delete never shifts,
  // works from the keyboard, and Escape returns focus to its button.
  await page.route(
    /\/v1\/transactions\/[^/]+\/refunds$/,
    async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 600));
      await route.continue();
    },
    { times: 1 },
  );
  await menu("80.00").focus();
  await page.keyboard.press("Enter");
  const checkingItem = page.getByRole("menuitem", { name: "Checking…" });
  await expect(checkingItem).toBeVisible();
  await expect(checkingItem).toBeDisabled();
  const deleteItem = page.getByRole("menuitem", { name: "Delete" });
  const deleteYBefore = (await deleteItem.boundingBox())?.y ?? 0;
  await expect(page.getByRole("menuitem", { name: "Refund" })).toBeVisible();
  const deleteYAfter = (await deleteItem.boundingBox())?.y ?? 0;
  expect(Math.abs(deleteYAfter - deleteYBefore)).toBeLessThanOrEqual(1);
  await expect(items).toHaveText(["Edit", "Refund", "Delete"]);
  await page.keyboard.press("Escape");
  await expect(items).toHaveCount(0);
  await expect(menu("80.00")).toBeFocused();

  // Edit in the row menu opens the drawer on plain click and preserves link semantics on modified click.
  await menu("80.00").click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  await expect(page).toHaveURL(/\/transactions$/);
  const menuEditDrawer = page.getByRole("dialog", { name: "Edit expense" });
  await expect(menuEditDrawer).toBeVisible();
  await menuEditDrawer.getByRole("button", { name: "Close" }).click();
  await expect(menuEditDrawer).toHaveCount(0);
  await menu("80.00").click();
  const [menuTab] = await Promise.all([
    page.context().waitForEvent("page"),
    page
      .getByRole("menuitem", { name: "Edit" })
      .click({ modifiers: ["ControlOrMeta"] }),
  ]);
  await expect(menuTab).toHaveURL(/\/transactions\/[0-9a-f-]+\/edit$/);
  await menuTab.close();
  if ((await items.count()) > 0) {
    await page.keyboard.press("Escape");
  }

  // The row is a link: a modified click opens the Correction page in a new tab.
  const [tab] = await Promise.all([
    page.context().waitForEvent("page"),
    row("80.00")
      .getByRole("link")
      .first()
      .click({ modifiers: ["ControlOrMeta"] }),
  ]);
  await expect(tab).toHaveURL(/\/transactions\/[0-9a-f-]+\/edit$/);
  await tab.close();
  await expect(page).toHaveURL(/\/transactions$/);

  // The row opens the Correction drawer without changing the URL, and Save refreshes history in place with the row lit.
  await row("80.00").getByRole("link").first().click();
  await expect(page).toHaveURL(/\/transactions$/);
  const editDrawer = page.getByRole("dialog", { name: "Edit expense" });
  await expect(editDrawer).toBeVisible();
  await editDrawer.getByLabel("Amount").fill("70");
  await editDrawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(editDrawer).toHaveCount(0);
  await expect(page).toHaveURL(/\/transactions$/);
  await expect(row("70.00")).toHaveAttribute("data-saved", "true");
  await expect(row("80.00")).toHaveCount(0);

  // Refund opens the Record refund drawer, and Save refreshes in place with the refund lit.
  await menu("70.00").click();
  await page.getByRole("menuitem", { name: "Refund" }).click();
  await expect(page).toHaveURL(/\/transactions$/);
  const refundDrawer = page.getByRole("dialog", { name: "Record refund" });
  await expect(refundDrawer).toBeVisible();
  await refundDrawer.getByLabel("Amount").fill("10");
  await refundDrawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(refundDrawer).toHaveCount(0);
  await expect(page).toHaveURL(/\/transactions$/);
  await expect(row("10.00").filter({ hasText: "Refund" })).toHaveAttribute(
    "data-saved",
    "true",
  );

  // A fully refunded expense disables Refund in its fixed slot, and cannot be deleted.
  await row("60.00")
    .filter({ hasNotText: "Refund" })
    .getByRole("button", { name: /^Actions for/ })
    .click();
  await expect(items).toHaveText(["Edit", "Fully refunded", "Delete"]);
  await expect(
    page.getByRole("menuitem", { name: "Fully refunded" }),
  ).toBeDisabled();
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

  // Non-expense rows show Edit and Delete; Delete asks first, then the row leaves the table.
  await menu("500.00").click();
  await expect(items).toHaveText(["Edit", "Delete"]);
  await page.getByRole("menuitem", { name: "Delete" }).click();
  const confirm = page.getByRole("alertdialog", {
    name: "Delete this income?",
  });
  await confirm.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(confirm).toHaveCount(0);
  await expect(page.getByText("Transaction deleted.")).toBeVisible();
  await expect(row("500.00")).toHaveCount(0);
});

test("desktop row returns keep the history page, filters and sort", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "The row link and menu are desktop-only");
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
  const open = (text: string) => row(text).getByRole("link").first().click();
  const editDrawer = page.getByRole("dialog", { name: "Edit expense" });
  const refundDrawer = page.getByRole("dialog", { name: "Record refund" });
  const expectKeptPage = () => {
    const url = new URL(page.url());
    expect(url.pathname).toBe("/transactions");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      type: "expense",
      sort: "amount",
      order: "desc",
      page: "2",
    });
  };

  // Cancel and Close both keep the same page without a highlight.
  await open("80.00");
  await editDrawer.getByRole("button", { name: "Cancel" }).click();
  await expect(editDrawer).toHaveCount(0);
  await expect(row("80.00")).toBeVisible();
  expectKeptPage();
  await open("80.00");
  await editDrawer.getByRole("button", { name: "Close" }).click();
  await expect(editDrawer).toHaveCount(0);
  await expect(row("80.00")).toBeVisible();
  expectKeptPage();

  // Save closes the drawer, refreshes in place, and lights the saved row.
  await open("80.00");
  await editDrawer.getByLabel("Amount").fill("70");
  await editDrawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(editDrawer).toHaveCount(0);
  await expect(row("70.00")).toHaveAttribute("data-saved", "true");
  expectKeptPage();

  // A save that moves the row off this page shows the floating Saved notice and reopens in the drawer.
  await open("70.00");
  await editDrawer.getByLabel("Amount").fill("900");
  await editDrawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(editDrawer).toHaveCount(0);
  const notice = page.getByRole("status").filter({ hasText: "Saved." });
  await expect(notice).toBeVisible();
  expectKeptPage();
  await expect(row("900.00")).toHaveCount(0);
  await notice.getByRole("link", { name: "View transaction" }).click();
  await expect(editDrawer).toBeVisible();
  await expect(editDrawer.getByLabel("Amount")).toHaveValue("900.00");
  await editDrawer.getByRole("button", { name: "Close" }).click();

  // A wallet page's row menu opens Record refund in the drawer and refreshes in place.
  await page.goto(`/wallets/${cashId}`);
  await menu("101.00").click();
  await page.getByRole("menuitem", { name: "Refund" }).click();
  await expect(refundDrawer).toBeVisible();
  await refundDrawer.getByLabel("Amount").fill("1");
  await refundDrawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(refundDrawer).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/wallets/${cashId}$`));
  await expect(page.locator("[data-saved]")).toContainText("Refund");
});
