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
  const monthPicker = page.getByLabel("Report month");
  const thisMonthButton = page.getByRole("button", { name: "This month" });
  const column = (name: RegExp) =>
    table.getByRole("columnheader").getByRole("button", { name });
  await expect(column(/^Aug/)).toHaveAttribute("aria-pressed", "true");
  await expect(column(/^Aug/)).toContainText("to 15th");
  await expect(monthPicker).toHaveText("August 2026");
  await expect(thisMonthButton).toHaveCount(0);
  // Months after Today show "—" and can't be selected.
  await expect(column(/^Sep/)).toBeDisabled();
  await expect(column(/^Dec/)).toBeDisabled();
  await expect(
    table.getByRole("button", { name: "Next half-year" }),
  ).toBeDisabled();

  await column(/^Jul/).click();
  await expect(page).toHaveURL(/[?&]month=2026-07/);
  await expect(column(/^Jul/)).toHaveAttribute("aria-pressed", "true");
  await expect(monthPicker).toHaveText("July 2026");
  await expect(thisMonthButton).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "July 2026 by category" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "July 2026", exact: true }),
  ).toBeVisible();

  await thisMonthButton.click();
  await expect(page).toHaveURL(/[?&]month=2026-08/);
  await expect(column(/^Aug/)).toHaveAttribute("aria-pressed", "true");
  await expect(monthPicker).toHaveText("August 2026");
  await expect(thisMonthButton).toHaveCount(0);

  await monthPicker.click();
  await page.getByRole("button", { name: "July 2026", exact: true }).click();
  await expect(page).toHaveURL(/[?&]month=2026-07/);
  await expect(column(/^Jul/)).toHaveAttribute("aria-pressed", "true");
  await expect(monthPicker).toHaveText("July 2026");

  await table.getByRole("button", { name: "Previous half-year" }).click();
  await expect(page).toHaveURL(/[?&]month=2026-01/);
  await expect(monthPicker).toHaveText("January 2026");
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
  const loadingStatus = page.getByText("Loading your report…");
  await expect(loadingStatus).toBeAttached();
  const loadingBox = await loadingStatus.boundingBox();
  expect(loadingBox?.height ?? 0).toBeLessThanOrEqual(1);
  await expect(page.getByText(/฿/)).toHaveCount(0);

  await expect(page.getByText(/^No spending in /)).toBeVisible();
  await expect(
    page.getByText(/^No income, expenses or refunds recorded in /),
  ).toBeVisible();
  const balancesCard = page.getByRole("region", { name: "Balances today" });
  await expect(
    balancesCard.getByText("Add a wallet to begin tracking balances."),
  ).toBeVisible();
  const createWalletLink = balancesCard.getByRole("link", {
    name: "Create wallet",
  });
  const [newTxBg, createWalletBg] = await Promise.all([
    page
      .getByRole("banner")
      .getByRole("link", { name: "New transaction" })
      .evaluate((el) => getComputedStyle(el).backgroundColor),
    createWalletLink.evaluate((el) => getComputedStyle(el).backgroundColor),
  ]);
  expect(createWalletBg).not.toBe(newTxBg);
  await createWalletLink.click();
  await expect(page).toHaveURL(/\/reports$/);
  const walletDialog = page.getByRole("dialog", { name: "New wallet" });
  await expect(walletDialog).toBeVisible();
  await walletDialog.getByRole("button", { name: "Close" }).click();
  await expect(walletDialog).toHaveCount(0);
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

  // Row 3 Balance over time sits below MonthExplained with Compare a wallet.
  const balanceTrend = page.getByRole("region", { name: "Balance over time" });
  await expect(balanceTrend).toBeVisible();
  const [balancesBox, trendBox] = await Promise.all([
    balancesCard.boundingBox(),
    balanceTrend.boundingBox(),
  ]);
  if (!balancesBox || !trendBox) {
    throw new Error("Missing Balances or Balance over time box");
  }
  expect(trendBox.y).toBeGreaterThan(balancesBox.y + balancesBox.height);
  await expect(
    balanceTrend.getByRole("slider", { name: "Selected day" }),
  ).toBeVisible();
  const readout = balanceTrend.locator("[data-balance-readout]");
  await expect(readout).toContainText("฿920.00");

  await balanceTrend.getByLabel("Compare a wallet").click();
  await page.getByRole("option", { name: "Cash" }).click();
  await expect(balanceTrend.locator("[data-wallet-line]")).toHaveCount(1);
  await expect(readout).toContainText("Cash฿920.00");
});

test("aligns to 96rem on wide monitors and recovers from invalid or future ?month=", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "Desktop Reports only");
  await signUpFreshUser(page);
  await page.setViewportSize({ width: 1680, height: 900 });
  await page.goto("/reports");

  const accountButton = page
    .getByRole("banner")
    .getByRole("button", { name: /^Account:/ });
  const halfYearCard = page.getByRole("region", { name: /–/ });
  const balanceTrend = page.getByRole("region", { name: "Balance over time" });
  const [accountBox, halfYearBox, trendBox] = await Promise.all([
    accountButton.boundingBox(),
    halfYearCard.boundingBox(),
    balanceTrend.boundingBox(),
  ]);
  if (!accountBox || !halfYearBox || !trendBox) {
    throw new Error("Missing alignment boxes");
  }
  const topBarRight = accountBox.x + accountBox.width;
  expect(
    Math.abs(halfYearBox.x + halfYearBox.width - topBarRight),
  ).toBeLessThanOrEqual(2);
  expect(
    Math.abs(trendBox.x + trendBox.width - topBarRight),
  ).toBeLessThanOrEqual(2);

  for (const badMonth of ["invalid", "2099-01"]) {
    await page.goto(`/reports?month=${badMonth}`);
    const alert = page.getByRole("alert");
    await expect(alert).toBeVisible();
    await expect(alert).toContainText("Choose a month up to this one.");
    await expect(alert.locator("svg")).toHaveCount(1);
    const recoverLink = page.getByRole("link", { name: "Go to this month" });
    await expect(recoverLink).toBeVisible();
    await recoverLink.click();
    await expect(page).toHaveURL(/\/reports$/);
    await expect(
      page.getByRole("region", { name: "Balance over time" }),
    ).toBeVisible();
  }
});
