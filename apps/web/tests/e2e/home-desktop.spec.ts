import { APP_TIME_ZONE, todayIn } from "@bookkeeping/domain/dates";
import { expect, test } from "@playwright/test";
import { createWalletThroughForm } from "./helpers/create-wallet";
import { expectNoClippedMoney } from "./helpers/expect-unclipped";
import { monthName, monthsOf, recordThroughForm } from "./helpers/home-desktop";
import { seedWallets } from "./helpers/seed-wallets";
import { signUpFreshUser } from "./helpers/sign-up-fresh-user";
import { isDesktop } from "./helpers/viewport";

test.afterEach(async ({ page }) => {
  expect(
    (await page.pageErrors({ filter: "all" })).map((error) => error.stack),
  ).toEqual([]);
});

test("the band compares this month with the same point last month, and the calendar chooses a day or a month", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "Phone keeps its Today card");
  await signUpFreshUser(page);
  await createWalletThroughForm(page, {
    name: "Cash",
    openingAmount: "1000",
    openingDate: "2025-01-01",
  });
  const today = todayIn({ timeZone: APP_TIME_ZONE });
  const { thisMonth, lastMonth } = monthsOf(today);
  // The 1st is inside the Same point last month whatever today is.
  await recordThroughForm(page, {
    type: "Income",
    amount: "300",
    date: `${lastMonth}-01`,
  });
  // The form's default date is Bangkok today.
  await recordThroughForm(page, { amount: "80" });

  await page.goto("/");
  const band = page.getByRole("region", { name: "Balances and this month" });
  await expect(band.getByRole("region", { name: "Spendable" })).toContainText(
    "฿1,220.00",
  );
  const figure = (name: string) =>
    band.getByRole("region", { name, exact: true });
  const lastShort = monthName(lastMonth, "short");
  await expect(figure("Income")).toContainText("฿0.00");
  await expect(figure("Income")).toContainText(
    new RegExp(`↓ ฿300\\.00 from (1–\\d+ |1 )?${lastShort}`),
  );
  await expect(figure("Net expenses")).toContainText("฿80.00");
  await expect(figure("Net")).toContainText("−฿80.00");
  await expect(figure("Net")).toContainText("↓ ฿380.00 from");
  await expect(band.locator("[data-sparkline]")).toHaveCount(3);

  // Days: the Report month, today marked and chosen, its panel beside.
  const calendar = page.getByRole("region", {
    name: monthName(thisMonth, "long"),
  });
  await expect(
    calendar
      .locator("fieldset + div")
      .getByText("Net expenses", { exact: true }),
  ).toBeVisible();
  const days = page.getByRole("group", { name: "Choose a day to read" });
  const todayCell = days.getByRole("button", { name: /, today, / });
  await expect(todayCell).toHaveAttribute("aria-pressed", "true");
  await expect(todayCell).toHaveAccessibleName(/Net expenses ฿80\.00$/);
  const panel = page.getByRole("region").filter({
    has: page.locator("#home-period-heading"),
  });
  await expect(panel).toContainText("฿80.00");
  await expect(panel.getByText("Income", { exact: true })).toHaveCount(0);
  await expect(panel.getByText("Net", { exact: true })).toHaveCount(0);
  await expect(panel.getByRole("table")).toContainText("Uncategorized");
  await expect(
    panel.getByRole("link", { name: /^View all transactions on / }),
  ).toHaveAttribute("href", `/transactions?from=${today}&to=${today}`);
  await expect(panel).not.toContainText(" from ");
  if (!today.endsWith("-01")) {
    const otherDay = days.locator(`[data-day="${thisMonth}-01"]`);
    await otherDay.focus();
    await page.keyboard.press("Enter");
    await expect(otherDay).toHaveAttribute("aria-pressed", "true");
    await expect(panel).toContainText("No transactions yet");
  }

  // Months by keyboard: the switch is a radio group, each month a button.
  await page.getByRole("radio", { name: "Days" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "Months" })).toBeChecked();
  const months = page.getByRole("group", { name: "Choose a month to read" });
  await expect(months.getByRole("button")).toHaveCount(6);
  await expect(
    page
      .getByRole("region", { name: /^Cash flow/ })
      .getByRole("link", { name: "Reports" }),
  ).toHaveAttribute("href", `/reports?month=${thisMonth}`);
  await expect(panel).toContainText(`${monthName(thisMonth, "long")} · Net`);
  await expect(panel).toContainText("−฿80.00");
  await expect(panel).toContainText("vs");
  await expect(panel.locator("[data-category-row]")).toContainText([
    /Uncategorized฿80\.00↑ ฿80\.00/,
  ]);
  // A finished month against the whole month before, which has no records.
  await months
    .getByRole("button", { name: `Show ${monthName(lastMonth, "long")}` })
    .focus();
  await page.keyboard.press("Enter");
  await expect(panel).toContainText(`${monthName(lastMonth, "long")} · Net`);
  await expect(panel).toContainText("฿300.00");
  await expect(panel).not.toContainText(" from ");
  await expect(panel).not.toContainText("vs ");
});

test("the band shows Set aside beneath Spendable when a Savings wallet exists", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "Phone keeps its own hero");
  await signUpFreshUser(page);
  await seedWallets(page, [
    {
      name: "Everyday",
      type: "cash",
      openingAmount: "1000.00",
      openingDate: "2026-09-01",
    },
    {
      name: "Rainy day",
      type: "bank_account",
      openingAmount: "250.00",
      openingDate: "2026-09-01",
      savings: true,
    },
  ]);
  await page.goto("/");
  const spendable = page.getByRole("region", { name: "Spendable" });
  await expect(spendable).toContainText("฿1,000.00");
  await expect(spendable).toContainText("Set aside ฿250.00");
  const rainyDayRow = page
    .getByRole("region", { name: "Wallets" })
    .locator("[data-wallet-row]")
    .filter({ hasText: "Rainy day" });
  await expect(rainyDayRow).toContainText("Bank account");
  await expect(rainyDayRow).toContainText("Set aside");
});

test("future calendar days are disabled and MonthPanel notable rises use bold Ink without amber", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "Desktop Home only");
  await signUpFreshUser(page);
  await createWalletThroughForm(page, {
    name: "Cash",
    openingAmount: "5000",
    openingDate: "2025-01-01",
  });
  const today = todayIn({ timeZone: APP_TIME_ZONE });
  const { lastMonth } = monthsOf(today);
  await recordThroughForm(page, {
    type: "Income",
    amount: "300",
    date: `${lastMonth}-01`,
  });
  await recordThroughForm(page, { amount: "1200" });

  await page.goto("/");
  const days = page.getByRole("group", { name: "Choose a day to read" });
  const panel = page.getByRole("region").filter({
    has: page.locator("#home-period-heading"),
  });

  // Future days in the current month are disabled and do not change DayPanel.
  const futureDays = days.locator("button[data-day]:disabled");
  if ((await futureDays.count()) > 0) {
    const firstFuture = futureDays.first();
    await expect(firstFuture).toBeDisabled();
    await expect(firstFuture).not.toHaveAttribute("aria-pressed");
    const headingBefore = await panel
      .locator("#home-period-heading")
      .textContent();
    await firstFuture.click({ force: true });
    await expect(panel.locator("#home-period-heading")).toHaveText(
      headingBefore ?? "",
    );
  }

  // Notable category rise (>= ฿1,000) renders in bold Ink with no amber hue.
  await page.getByRole("radio", { name: "Months" }).click();
  const categoryRow = panel.locator("[data-category-row]").first();
  await expect(categoryRow).toContainText("Uncategorized");
  await expect(categoryRow.locator('[data-hue="amber"]')).toHaveCount(0);
  const changeContainer = categoryRow.locator(":scope > span").last();
  await expect(changeContainer).toContainText("↑ ฿1,200.00");
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await expect(page.locator("html")).toHaveAttribute("data-scheme", scheme);
    const styles = await changeContainer.evaluate((element) => {
      const computed = getComputedStyle(element);
      const bodyColor = getComputedStyle(document.body).color;
      return {
        fontWeight: Number(computed.fontWeight),
        color: computed.color,
        bodyColor,
      };
    });
    expect(styles.fontWeight).toBeGreaterThanOrEqual(600);
    expect(styles.color).toBe(styles.bodyColor);
  }
});

test("DayPanel shows Income and Net only on days with non-zero Income, and calendar legend labels Net expenses", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "Desktop Home only");
  await signUpFreshUser(page);
  await createWalletThroughForm(page, {
    name: "Cash",
    openingAmount: "10000",
    openingDate: "2025-01-01",
  });
  const today = todayIn({ timeZone: APP_TIME_ZONE });
  const { thisMonth } = monthsOf(today);
  const dayOfMonth = Number(today.slice(8));

  // Mixed day on today: Income + Expense.
  await recordThroughForm(page, { type: "Income", amount: "7500" });
  await recordThroughForm(page, { amount: "7545.59" });
  // Income-only day on the 1st when today is the 2nd or later.
  if (dayOfMonth >= 2) {
    await recordThroughForm(page, {
      type: "Income",
      amount: "500",
      date: `${thisMonth}-01`,
    });
  }
  // Spend-only day on the 2nd when today is the 3rd or later.
  if (dayOfMonth >= 3) {
    await recordThroughForm(page, {
      amount: "80",
      date: `${thisMonth}-02`,
    });
  }

  await page.goto("/");
  const calendar = page.getByRole("region", {
    name: monthName(thisMonth, "long"),
  });
  await expect(
    calendar
      .locator("fieldset + div")
      .getByText("Net expenses", { exact: true }),
  ).toBeVisible();

  const days = page.getByRole("group", { name: "Choose a day to read" });
  const todayCell = days.getByRole("button", { name: /, today, / });
  await expect(todayCell).toHaveAccessibleName(/Net expenses ฿7,545\.59$/);
  await expect(todayCell).toContainText("฿7,546");

  const panel = page.getByRole("region").filter({
    has: page.locator("#home-period-heading"),
  });
  await expect(panel).toContainText("Net expenses");
  await expect(panel).toContainText("฿7,545.59");
  await expect(panel.getByText("Income", { exact: true })).toBeVisible();
  await expect(panel).toContainText("฿7,500.00");
  await expect(panel.getByText("Net", { exact: true })).toBeVisible();
  await expect(panel).toContainText("−฿45.59");

  for (const width of [1024, 1180, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await expectNoClippedMoney(page);
  }

  if (dayOfMonth >= 2) {
    const incomeOnlyDay = days.locator(`[data-day="${thisMonth}-01"]`);
    await incomeOnlyDay.focus();
    await page.keyboard.press("Enter");
    await expect(incomeOnlyDay).toHaveAttribute("aria-pressed", "true");
    await expect(panel).toContainText("฿0.00");
    await expect(panel.getByText("Income", { exact: true })).toBeVisible();
    await expect(panel.getByText("Net", { exact: true })).toBeVisible();
    await expect(panel).toContainText("฿500.00");
  }

  if (dayOfMonth >= 3) {
    const spendOnlyDay = days.locator(`[data-day="${thisMonth}-02"]`);
    await spendOnlyDay.click();
    await expect(spendOnlyDay).toHaveAttribute("aria-pressed", "true");
    await expect(panel).toContainText("฿80.00");
    await expect(panel.getByText("Income", { exact: true })).toHaveCount(0);
    await expect(panel.getByText("Net", { exact: true })).toHaveCount(0);
  }
});
