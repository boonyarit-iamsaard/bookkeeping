import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { createWalletThroughForm } from "./helpers/create-wallet";
import { signUpFreshUser } from "./helpers/sign-up-fresh-user";
import { isDesktop } from "./helpers/viewport";

test.setTimeout(120_000);

test.afterEach(async ({ page }) => {
  expect(
    (await page.pageErrors({ filter: "all" })).map((error) => error.stack),
  ).toEqual([]);
});

async function expectSummary(
  page: Page,
  expected: Readonly<{
    income: string;
    incomeCaption: string;
    netExpenses: string;
    netExpensesCaption: string;
    net: string;
    netCaption: string;
  }>,
) {
  const incomeCard = page.getByRole("region", { name: "Income" });
  const expensesCard = page.getByRole("region", { name: "Net expenses" });
  const netCard = page.getByRole("region", { name: "Net", exact: true });
  await expect(incomeCard).toContainText(expected.income);
  await expect(incomeCard).toContainText(expected.incomeCaption);
  await expect(expensesCard).toContainText(expected.netExpenses);
  await expect(expensesCard).toContainText(expected.netExpensesCaption);
  await expect(netCard).toContainText(expected.net);
  await expect(netCard).toContainText(expected.netCaption);
}

test("desktop history refreshes summary widgets after record, edit, refund, and delete", {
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

  // Record an income through the top-bar New transaction dialog.
  await page.getByRole("link", { name: "New transaction" }).click();
  const recordDialog = page.getByRole("dialog", { name: "New transaction" });
  await expect(recordDialog).toBeVisible();
  await recordDialog.getByRole("radio", { name: "Income" }).click();
  await recordDialog.getByLabel("Amount").fill("500");
  await recordDialog
    .getByRole("button", { name: "Save +฿500.00 · Cash" })
    .click();
  await expect(recordDialog).toHaveCount(0);
  await expectSummary(page, {
    income: "฿500.00",
    incomeCaption: "1 entry",
    netExpenses: "฿0.00",
    netExpensesCaption: "0 expenses",
    net: "฿500.00",
    netCaption: "1 transaction",
  });

  // Record an expense through the top-bar New transaction dialog.
  await page.getByRole("link", { name: "New transaction" }).click();
  await expect(recordDialog).toBeVisible();
  await recordDialog.getByLabel("Amount").fill("80");
  await recordDialog
    .getByRole("button", { name: "Save −฿80.00 · Cash" })
    .click();
  await expect(recordDialog).toHaveCount(0);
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

  // Edit (correct) the expense from 80 to 70.
  await menu("80.00").click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  const editDialog = page.getByRole("dialog", { name: "Edit expense" });
  await editDialog.getByLabel("Amount").fill("70");
  await editDialog.getByRole("button", { name: "Save −฿70.00 · Cash" }).click();
  await expect(editDialog).toHaveCount(0);
  await expectSummary(page, {
    income: "฿500.00",
    incomeCaption: "1 entry",
    netExpenses: "฿70.00",
    netExpensesCaption: "1 expense",
    net: "฿430.00",
    netCaption: "2 transactions",
  });

  // Refund 10 against the 70 expense.
  await menu("70.00").click();
  await page.getByRole("menuitem", { name: "Refund" }).click();
  const refundDialog = page.getByRole("dialog", { name: "Record refund" });
  await refundDialog.getByLabel("Amount").fill("10");
  await refundDialog
    .getByRole("button", { name: "Save +฿10.00 · Cash" })
    .click();
  await expect(refundDialog).toHaveCount(0);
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
