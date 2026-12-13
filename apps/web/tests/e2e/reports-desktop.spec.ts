import { expect, test } from "@playwright/test";
import { createWalletThroughForm } from "./helpers/create-wallet";
import { expectSavedRecord } from "./helpers/expect-saved-record";
import { signUpFreshUser } from "./helpers/sign-up-fresh-user";
import { isDesktop } from "./helpers/viewport";

test.afterEach(async ({ page }) => {
  expect(
    (await page.pageErrors({ filter: "all" })).map((error) => error.stack),
  ).toEqual([]);
});

test("the half-year table selects a month into the address, and steps no further than Today", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "Phone keeps its month picker");
  await signUpFreshUser(page);
  await page.clock.setFixedTime(new Date("2026-08-15T12:00:00+07:00"));
  await page.goto("/reports");

  const table = page.getByRole("region", { name: "July – December 2026" });
  const column = (name: RegExp) =>
    table.getByRole("columnheader").getByRole("button", { name });
  await expect(column(/^Aug/)).toHaveAttribute("aria-pressed", "true");
  await expect(column(/^Aug/)).toContainText("to 15th");
  // Months after Today show "—" and can't be selected.
  await expect(column(/^Sep/)).toBeDisabled();
  await expect(column(/^Dec/)).toBeDisabled();
  await expect(
    table.getByRole("button", { name: "Next half-year" }),
  ).toBeDisabled();

  await column(/^Jul/).click();
  await expect(page).toHaveURL(/[?&]month=2026-07/);
  await expect(column(/^Jul/)).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("heading", { name: "July 2026 by category" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "July 2026", exact: true }),
  ).toBeVisible();

  await table.getByRole("button", { name: "Previous half-year" }).click();
  await expect(page).toHaveURL(/[?&]month=2026-01/);
  const earlier = page.getByRole("region", { name: "January – June 2026" });
  await expect(
    earlier.getByRole("button", { name: "Next half-year" }),
  ).toBeEnabled();
  await expect(
    page.getByRole("heading", { name: "January 2026 by category" }),
  ).toBeVisible();
});

test("loads without sample money, then shows the month's figures and an empty state per card", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "Phone keeps its single column");
  await signUpFreshUser(page);
  await page.goto("/wallets");
  await page.route("**/v1/reports/monthly?*", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2_500));
    await route.continue();
  });
  await page
    .getByRole("navigation", { name: "Primary" })
    .getByRole("link", { name: "Reports", exact: true })
    .click();
  await expect(page.getByText("Loading your report…")).toBeVisible();
  await expect(page.getByText(/฿/)).toHaveCount(0);

  await expect(page.getByText(/^No spending in /)).toBeVisible();
  await expect(
    page.getByText(/^No income, expenses or refunds recorded in /),
  ).toBeVisible();
  await expect(
    page.getByText("Add a wallet to begin tracking balances."),
  ).toBeVisible();
  await page.unroute("**/v1/reports/monthly?*");

  await createWalletThroughForm(page, {
    name: "Cash",
    openingAmount: "1000",
    openingDate: "2025-01-01",
  });
  await page.goto("/transactions/new");
  await page.getByLabel("Amount").fill("80");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expectSavedRecord(page);
  await page.goto("/reports");
  const netExpenses = page.getByRole("row", { name: /^Net expenses/ });
  await expect(netExpenses).toContainText("฿80.00");
  await expect(page.getByRole("row", { name: /^Total balance/ })).toContainText(
    "฿920.00",
  );
  await expect(page.locator("[data-summary='netExpenses']")).toContainText(
    "฿80.00",
  );
});
