import { expect, test } from "@playwright/test";
import { createWalletThroughForm } from "./helpers/create-wallet";
import { expectSummary } from "./helpers/expect-summary";
import { signUpFreshUser } from "./helpers/sign-up-fresh-user";
import { isDesktop } from "./helpers/viewport";

test.setTimeout(120_000);

test.afterEach(async ({ page }) => {
  expect(
    (await page.pageErrors({ filter: "all" })).map((error) => error.stack),
  ).toEqual([]);
});

test("desktop history refreshes summary widgets after record, correct, refund, and delete", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "Desktop summary strip is desktop-only");
  await signUpFreshUser(page);
  await createWalletThroughForm(page, {
    name: "Cash",
    openingAmount: "1000",
    openingDate: "2026-09-01",
  });

  await page.goto("/transactions");
  await expect(page.getByText("Nothing recorded yet")).toBeVisible();
  await expect(page.getByRole("region", { name: "Income" })).toHaveCount(0);

  // Record an income through the top bar's New transaction drawer, which refreshes in place.
  const drawer = page.getByRole("dialog", { name: "New transaction" });
  const plus = page
    .getByRole("banner")
    .getByRole("link", { name: "New transaction" });
  await plus.click();
  await drawer.getByRole("radio", { name: "Income" }).click();
  await drawer.getByLabel("Amount").fill("500");
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  await expect(page.locator("[data-saved]")).toBeVisible();
  await expectSummary(page, {
    income: "฿500.00",
    incomeCaption: "1 entry",
    netExpenses: "฿0.00",
    netExpensesCaption: "0 expenses",
    net: "฿500.00",
    netCaption: "1 transaction",
  });

  // Record an expense the same way.
  await plus.click();
  await drawer.getByLabel("Amount").fill("80");
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  await expect(page.locator("[data-saved]")).toBeVisible();
  await expectSummary(page, {
    income: "฿500.00",
    incomeCaption: "1 entry",
    netExpenses: "฿80.00",
    netExpensesCaption: "1 expense",
    net: "฿420.00",
    netCaption: "2 transactions",
  });

  const rows = page.locator("[data-transaction-row]");
  const menu = (text: string) =>
    rows
      .filter({ hasText: text })
      .getByRole("button", { name: /^Actions for/ });

  // Correct the expense from 80 to 70 through its row in the drawer.
  await rows.filter({ hasText: "80.00" }).getByRole("link").first().click();
  const editDrawer = page.getByRole("dialog", { name: "Edit expense" });
  await editDrawer.getByLabel("Amount").fill("70");
  await editDrawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(editDrawer).toHaveCount(0);
  await expect(page).toHaveURL(/\/transactions$/);
  await expectSummary(page, {
    income: "฿500.00",
    incomeCaption: "1 entry",
    netExpenses: "฿70.00",
    netExpensesCaption: "1 expense",
    net: "฿430.00",
    netCaption: "2 transactions",
  });

  // Refund 10 against the 70 expense through the row menu in the drawer.
  await menu("70.00").click();
  await page.getByRole("menuitem", { name: "Refund" }).click();
  const refundDrawer = page.getByRole("dialog", { name: "Record refund" });
  await refundDrawer.getByLabel("Amount").fill("10");
  await refundDrawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(refundDrawer).toHaveCount(0);
  await expect(page).toHaveURL(/\/transactions$/);
  await expectSummary(page, {
    income: "฿500.00",
    incomeCaption: "1 entry",
    netExpenses: "฿60.00",
    netExpensesCaption: "1 expense · 1 refund",
    net: "฿440.00",
    netCaption: "3 transactions",
  });

  // Delete the 500 income.
  await menu("500.00").click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  const confirmDialog = page.getByRole("alertdialog", {
    name: "Delete this income?",
  });
  await confirmDialog
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(confirmDialog).toHaveCount(0);
  await expectSummary(page, {
    income: "฿0.00",
    incomeCaption: "0 entries",
    netExpenses: "฿60.00",
    netExpensesCaption: "1 expense · 1 refund",
    net: "−฿60.00",
    netCaption: "2 transactions",
  });
});
