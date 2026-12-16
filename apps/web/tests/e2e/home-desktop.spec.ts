import { randomUUID } from "node:crypto";
import { APP_TIME_ZONE, todayIn } from "@bookkeeping/domain/dates";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { z } from "zod";
import { chooseDate } from "./helpers/choose-date";
import { createWalletThroughForm } from "./helpers/create-wallet";
import { expectSavedRecord } from "./helpers/expect-saved-record";
import { expectNoClippedMoney } from "./helpers/expect-unclipped";
import { seedWallets } from "./helpers/seed-wallets";
import { signUpFreshUser } from "./helpers/sign-up-fresh-user";
import { isDesktop } from "./helpers/viewport";

const listSchema = z.object({
  items: z.array(z.object({ id: z.string(), name: z.string() })),
});

/** The element's box, failing the test when it has none rather than comparing nulls. */
async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error("The element has no box");
  }
  return box;
}

function monthName(month: string, style: "short" | "long") {
  return new Date(`${month}-01T00:00:00Z`).toLocaleString("en-US", {
    month: style,
    ...(style === "long" && { year: "numeric" }),
    timeZone: "UTC",
  });
}

/** `today`'s month and the one before it, as YYYY-MM. */
function monthsOf(today: string) {
  const start = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
  start.setUTCMonth(start.getUTCMonth() - 1);
  return {
    thisMonth: today.slice(0, 7),
    lastMonth: start.toISOString().slice(0, 7),
  };
}

async function recordThroughForm(
  page: Page,
  { type, amount, date }: { type?: "Income"; amount: string; date?: string },
) {
  await page.goto("/transactions/new");
  if (type) {
    await page.getByRole("radio", { name: type }).click();
  }
  await page.getByLabel("Amount").fill(amount);
  if (date) {
    await chooseDate(page.getByLabel("Date", { exact: true }), date);
  }
  await page.getByRole("button", { name: "Save", exact: true }).click();
  return expectSavedRecord(page);
}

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
  const days = page.getByRole("group", { name: "Choose a day to read" });
  const todayCell = days.getByRole("button", { name: /, today, / });
  await expect(todayCell).toHaveAttribute("aria-pressed", "true");
  await expect(todayCell).toHaveAccessibleName(/Net expenses ฿80\.00$/);
  const panel = page.getByRole("region").filter({
    has: page.locator("#home-period-heading"),
  });
  await expect(panel).toContainText("฿80.00");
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

test("both columns end level, nothing is clipped, and a saved record is marked in Recent", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "Phone keeps its single column");
  await signUpFreshUser(page);
  await createWalletThroughForm(page, {
    name: "Cash",
    openingAmount: "10000000",
    openingDate: "2025-01-01",
  });
  await createWalletThroughForm(page, {
    name: "Old card",
    openingAmount: "50",
    openingDate: "2026-09-01",
  });
  await page.getByRole("link", { name: "Old card", exact: true }).click();
  await page.getByRole("link", { name: "Manage" }).click();
  await page
    .getByRole("button", { name: "Archive wallet", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Unarchive wallet", exact: true }),
  ).toBeVisible();
  // A five-figure day must fit its calendar cell at 1024.
  await recordThroughForm(page, {
    amount: "12345.67",
    date: `${monthsOf(todayIn({ timeZone: APP_TIME_ZONE })).thisMonth}-01`,
  });
  const saved = await recordThroughForm(page, { amount: "80" });
  const savedId = /\/transactions\/([0-9a-f-]+)/.exec(
    (await saved.locator("a").first().getAttribute("href")) ?? "",
  )?.[1];
  if (!savedId) {
    throw new Error("Missing saved expense link");
  }

  await page.goto(`/?created=${savedId}`);
  const band = page.getByRole("region", { name: "Balances and this month" });
  const calendar = page.getByRole("group", { name: "Choose a day to read" });
  const recent = page.getByRole("region", { name: "Recent transactions" });
  const wallets = page.getByRole("region", { name: "Wallets" });
  const panel = page.getByRole("region").filter({
    has: page.locator("#home-period-heading"),
  });
  for (const width of [1280, 1180, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    const [bandBox, calendarBox, recentBox, panelBox, walletsBox] =
      await Promise.all(
        [band, calendar, recent, panel, wallets].map((locator) =>
          boxOf(locator),
        ),
      );
    expect(calendarBox.y).toBeGreaterThan(bandBox.y + bandBox.height);
    expect(recentBox.y).toBeGreaterThan(calendarBox.y + calendarBox.height);
    expect(panelBox.x).toBeGreaterThan(calendarBox.x + calendarBox.width);
    expect(walletsBox.y).toBeGreaterThan(panelBox.y + panelBox.height);
    // 7fr beside 5fr, and both columns end level.
    expect(recentBox.width).toBeGreaterThan(walletsBox.width);
    expect(recentBox.y + recentBox.height).toBeCloseTo(
      walletsBox.y + walletsBox.height,
      0,
    );
    await expectNoClippedMoney(page);
  }

  // HomeBand stacks into 2 rows at 1024px–1180px and returns to 1 row at 1440px.
  const spendableRegion = band.getByRole("region", { name: "Spendable" });
  const incomeRegion = band.getByRole("region", {
    name: "Income",
    exact: true,
  });
  const expensesRegion = band.getByRole("region", {
    name: "Net expenses",
    exact: true,
  });
  const netRegion = band.getByRole("region", { name: "Net", exact: true });
  for (const width of [1024, 1180]) {
    await page.setViewportSize({ width, height: 900 });
    const [spendableBox, incomeBox, expensesBox, netBox] = await Promise.all(
      [spendableRegion, incomeRegion, expensesRegion, netRegion].map((loc) =>
        boxOf(loc),
      ),
    );
    expect(incomeBox.y).toBeGreaterThanOrEqual(
      spendableBox.y + spendableBox.height - 1,
    );
    expect(expensesBox.y).toBeCloseTo(incomeBox.y, 0);
    expect(netBox.y).toBeCloseTo(incomeBox.y, 0);
    await expectNoClippedMoney(page);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  const [spendable1440, income1440] = await Promise.all([
    boxOf(spendableRegion),
    boxOf(incomeRegion),
  ]);
  expect(income1440.x).toBeGreaterThan(
    spendable1440.x + spendable1440.width - 1,
  );

  // On >= 1600px viewports, Home aligns flush to the 96rem top bar right edge.
  await page.setViewportSize({ width: 1680, height: 900 });
  const [band1680, account1680] = await Promise.all([
    boxOf(band),
    boxOf(page.getByRole("banner").getByRole("button", { name: /^Account:/ })),
  ]);
  expect(
    Math.abs(band1680.x + band1680.width - (account1680.x + account1680.width)),
  ).toBeLessThanOrEqual(2);
  await page.setViewportSize({ width: 1280, height: 900 });

  await expect(
    wallets.getByRole("link", { name: "All wallets" }),
  ).toHaveAttribute("href", "/wallets");
  const walletRows = wallets.locator("[data-wallet-row]");
  await expect(walletRows).toHaveCount(1);
  await expect(walletRows).toContainText("฿9,987,574.33");
  await expect(wallets).toContainText("Total balance");
  await expect(wallets).toContainText("฿9,987,624.33");
  await expect(wallets).toContainText("1 archived wallet not shown");

  const recentTable = recent.getByRole("table", {
    name: "Recent transactions",
  });
  await expect(recentTable.getByRole("columnheader")).toHaveText([
    "Date",
    "Category",
    "Wallet",
    "Amount",
  ]);
  const row = recentTable.locator("[data-saved]");
  await expect(row).toContainText("Uncategorized");
  await expect(row).toContainText("−฿80.00");
  const beforeClick = page.url();
  await row.getByRole("link").click();
  expect(page.url()).toBe(beforeClick);
  const editDrawer = page.getByRole("dialog", { name: "Edit expense" });
  await expect(editDrawer.getByLabel("Amount")).toHaveValue("80.00");
  await editDrawer.getByRole("button", { name: "Close" }).click();
  await expect(editDrawer).toHaveCount(0);
  await recent.getByRole("link", { name: "View all transactions" }).click();
  await expect(page).toHaveURL(/\/transactions$/);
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

test("a new user sees the same layout with an empty state in each card", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "Phone keeps its own empty state");
  await signUpFreshUser(page);
  await page.goto("/");
  const band = page.getByRole("region", { name: "Balances and this month" });
  await expect(band.getByRole("region", { name: "Spendable" })).toContainText(
    "฿0.00",
  );
  await expect(band.locator("[data-sparkline] path")).toHaveCount(0);
  await expect(
    page.getByRole("group", { name: "Choose a day to read" }),
  ).toBeVisible();
  const addFirstWallet = page.getByRole("link", {
    name: "Add your first wallet",
  });
  await expect(addFirstWallet).toHaveAttribute("href", "/wallets/new");
  await addFirstWallet.click();
  await expect(page).toHaveURL(/\/$/);
  const walletDialog = page.getByRole("dialog", { name: "New wallet" });
  await expect(walletDialog).toBeVisible();
  await walletDialog.getByRole("button", { name: "Close" }).click();
  await expect(walletDialog).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "Recent transactions" }),
  ).toContainText("No transactions yet");
});

test("a long category name leaves the recent records' Wallet visible", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "Phone keeps its single column");
  await signUpFreshUser(page);
  await seedWallets(page, [
    {
      name: "Everyday bank account",
      type: "bank_account",
      openingAmount: "1000.00",
      openingDate: "2026-09-01",
    },
  ]);
  const apiOrigin = process.env.VITE_API_ORIGIN;
  if (!apiOrigin) {
    throw new Error("The browser test has no API origin");
  }
  const headers = { origin: new URL(page.url()).origin };
  const ids = async (path: string) =>
    listSchema.parse(
      await (
        await page.request.get(`${apiOrigin}/v1/${path}`, { headers })
      ).json(),
    ).items;
  const created = await page.request.post(`${apiOrigin}/v1/categories`, {
    headers: { ...headers, "idempotency-key": randomUUID() },
    data: {
      kind: "expense",
      name: "Kitchen appliances and cookware replacements",
      iconId: "store",
      parent: {
        create: { name: "Household maintenance and family", iconId: "store" },
      },
    },
  });
  expect(created.ok(), await created.text()).toBe(true);
  const category = (await ids("categories")).find((item) =>
    item.name.startsWith("Kitchen appliances"),
  );
  const [wallet] = await ids("wallets");
  const response = await page.request.post(`${apiOrigin}/v1/transactions`, {
    headers: { ...headers, "idempotency-key": randomUUID() },
    data: {
      type: "expense",
      amount: { value: "45.00", currency: "THB" },
      walletId: wallet?.id,
      categoryId: category?.id,
      transactionDate: todayIn({ timeZone: APP_TIME_ZONE }),
      note: "",
    },
  });
  expect(response.ok(), await response.text()).toBe(true);

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  const row = page
    .getByRole("table", { name: "Recent transactions" })
    .getByRole("row", { name: /Kitchen appliances/ });
  const walletCell = row.getByRole("cell").nth(2);
  await expect(walletCell).toContainText("Everyday bank account");
  expect((await boxOf(walletCell)).width).toBeGreaterThan(64);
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
