import { randomUUID } from "node:crypto";
import { APP_TIME_ZONE, todayIn } from "@bookkeeping/domain/dates";
import type { Locator } from "@playwright/test";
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

/** The 15th of the month before `today`'s, and that month's short name. */
function lastMonthOf(today: string) {
  const start = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
  start.setUTCMonth(start.getUTCMonth() - 1);
  return {
    date: `${start.toISOString().slice(0, 7)}-15`,
    name: start.toLocaleString("en-US", { month: "short", timeZone: "UTC" }),
  };
}

test.afterEach(async ({ page }) => {
  expect(
    (await page.pageErrors({ filter: "all" })).map((error) => error.stack),
  ).toEqual([]);
});

test("the tiles compare this month with last, and the cash flow spans six or twelve months", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "Phone keeps its Today card");
  await signUpFreshUser(page);
  await createWalletThroughForm(page, {
    name: "Cash",
    openingAmount: "1000",
    openingDate: "2025-01-01",
  });
  const lastMonth = lastMonthOf(todayIn({ timeZone: APP_TIME_ZONE }));
  await page.goto("/transactions/new");
  await page.getByRole("radio", { name: "Income" }).click();
  await page.getByLabel("Amount").fill("300");
  await chooseDate(page.getByLabel("Date", { exact: true }), lastMonth.date);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expectSavedRecord(page);
  // The form's default date is Bangkok today, in this month.
  await page.goto("/transactions/new");
  await page.getByLabel("Amount").fill("80");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expectSavedRecord(page);

  await page.goto("/");
  await expect(
    page.getByRole("region", { name: "Total balance" }),
  ).toContainText("฿1,220.00");
  const tile = (name: string) =>
    page.getByRole("region", { name, exact: true });
  await expect(tile("Income")).toContainText("฿0.00");
  await expect(tile("Income")).toContainText(
    `↓ ฿300.00 from ${lastMonth.name}`,
  );
  await expect(tile("Net expenses")).toContainText("฿80.00");
  await expect(tile("Net expenses")).toContainText(
    `↑ ฿80.00 from ${lastMonth.name}`,
  );
  await expect(tile("Net")).toContainText("−฿80.00");
  await expect(tile("Net")).toContainText(`↓ ฿380.00 from ${lastMonth.name}`);
  await expect(tile("Income").getByRole("img", { name: "down" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Today" })).toHaveCount(0);

  const cashFlow = page.getByRole("region", { name: "Cash flow" });
  const months = cashFlow.getByRole("group", {
    name: "Choose a month to read",
  });
  await expect(cashFlow.getByRole("radio", { name: "6 months" })).toBeChecked();
  await expect(cashFlow.getByRole("link", { name: "Reports" })).toHaveAttribute(
    "href",
    /\/reports\?month=\d{4}-\d{2}$/,
  );
  await expect(months.getByRole("button")).toHaveCount(6);
  // The header reads one month: this one, then whichever is hovered, clicked or pressed.
  const readout = cashFlow.getByRole("status");
  const monthName = (date: string) =>
    new Date(`${date.slice(0, 7)}-01T00:00:00Z`).toLocaleString("en-US", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  const thisMonth = monthName(todayIn({ timeZone: APP_TIME_ZONE }));
  const previousMonth = monthName(lastMonth.date);
  await expect(readout).toContainText(thisMonth);
  await expect(readout).toContainText("Net expenses฿80.00");
  await months.getByRole("button", { name: `Show ${previousMonth}` }).hover();
  await expect(readout).toContainText(previousMonth);
  await expect(readout).toContainText("Income฿300.00");
  await months.getByRole("button", { name: `Show ${thisMonth}` }).click();
  await expect(readout).toContainText(thisMonth);
  await months.getByRole("button", { name: `Show ${previousMonth}` }).focus();
  await page.keyboard.press("Enter");
  await expect(readout).toContainText(previousMonth);
  await cashFlow.getByRole("radio", { name: "12 months" }).click();
  await expect(months.getByRole("button")).toHaveCount(12);
  await expect(
    cashFlow.getByRole("table", {
      name: "Income and net expenses for each of the last twelve months",
    }),
  ).toBeAttached();
  await cashFlow.getByRole("radio", { name: "6 months" }).click();
  await expect(months.getByRole("button")).toHaveCount(6);

  // Reports shows Home's cached monthly reports at once; held answers would
  // otherwise keep its loader waiting past the assertion's timeout.
  await page.route("**/v1/reports/monthly?*", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 5_000));
    await route.continue();
  });
  await page
    .getByRole("navigation", { name: "Primary" })
    .getByRole("link", { name: "Reports", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Net", exact: true }),
  ).toContainText("−฿80.00", { timeout: 2_000 });
});

test("the desktop grid compares category spending by month, then sets the wallets beside the recent records", {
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
  const today = todayIn({ timeZone: APP_TIME_ZONE });
  const lastMonth = lastMonthOf(today);
  await page.goto("/transactions/new");
  await page.getByLabel("Amount").fill("30");
  await chooseDate(page.getByLabel("Date", { exact: true }), lastMonth.date);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expectSavedRecord(page);
  await page.goto("/transactions/new");
  await page.getByLabel("Amount").fill("80");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const saved = await expectSavedRecord(page);
  const savedId = /\/transactions\/([0-9a-f-]+)/.exec(
    (await saved.locator("a").first().getAttribute("href")) ?? "",
  )?.[1];
  if (!savedId) {
    throw new Error("Missing saved expense link");
  }

  const thisMonthName = new Date(`${today}T00:00:00Z`).toLocaleString("en-US", {
    month: "short",
    timeZone: "UTC",
  });
  await page.goto(`/?created=${savedId}`);
  const total = page.getByRole("region", { name: "Total balance" });
  const netExpenses = page.getByRole("region", { name: "Net expenses" });
  await expect(total).toContainText("฿9,999,940.00");
  await expect(netExpenses).toContainText("฿80.00");
  // Row 1: the hero and this month's three figures, four across at 1280px
  // and two by two at 1024px.
  const stripBoxes = () =>
    Promise.all(
      ["Total balance", "Income", "Net expenses", "Net"].map((name) =>
        boxOf(page.getByRole("region", { name, exact: true })),
      ),
    );
  const [totalBox, incomeBox, netExpensesBox, netBox] = await stripBoxes();
  for (const [left, right] of [
    [totalBox, incomeBox],
    [incomeBox, netExpensesBox],
    [netExpensesBox, netBox],
  ] as const) {
    expect(right.y).toBeCloseTo(left.y, 0);
    expect(right.x).toBeGreaterThan(left.x + left.width - 1);
  }
  await page.setViewportSize({ width: 1024, height: 900 });
  const narrow = await stripBoxes();
  const [narrowTotal, narrowIncome, narrowNetExpenses, narrowNet] = narrow;
  expect(narrowIncome.y).toBeCloseTo(narrowTotal.y, 0);
  expect(narrowNetExpenses.y).toBeGreaterThan(
    narrowTotal.y + narrowTotal.height,
  );
  expect(narrowNetExpenses.x).toBeCloseTo(narrowTotal.x, 0);
  expect(narrowNet.y).toBeCloseTo(narrowNetExpenses.y, 0);
  await expectNoClippedMoney(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  const cashFlowBox = await boxOf(
    page.getByRole("region", { name: "Cash flow" }),
  );
  expect(cashFlowBox.y).toBeGreaterThan(totalBox.y + totalBox.height);

  // Row 2: the cash flow beside this month's spending, keyed against last month's.
  const categories = page.getByRole("region", { name: "Spending by category" });
  await expect(categories).toContainText(thisMonthName);
  await expect(categories).toContainText(lastMonth.name);
  const comparison = categories.getByRole("table");
  await expect(comparison.getByRole("columnheader")).toHaveText([
    "Category",
    "This month",
    "Change",
  ]);
  await expect(
    comparison.getByRole("row", { name: /Uncategorized/ }).getByRole("cell"),
  ).toHaveText(["Uncategorized", "฿80.00", "↑ ฿50.00"]);
  const categoriesBox = await boxOf(categories);
  expect(categoriesBox.y).toBeCloseTo(cashFlowBox.y, 0);
  expect(categoriesBox.height).toBeCloseTo(cashFlowBox.height, 0);
  expect(categoriesBox.x).toBeGreaterThan(cashFlowBox.x + cashFlowBox.width);
  expect(categoriesBox.width).toBeLessThan(cashFlowBox.width);

  // Row 3: the 4-col Wallets list beside the 8-col recent records.
  const wallets = page.getByRole("region", { name: "Wallets" });
  await expect(wallets.getByRole("table")).toHaveCount(0);
  await expect(
    wallets.getByRole("link", { name: "All wallets" }),
  ).toHaveAttribute("href", "/wallets");
  const walletRows = wallets.locator("[data-wallet-row]");
  await expect(walletRows).toHaveCount(1);
  const cashRow = walletRows.filter({ hasText: "Cash" });
  await expect(cashRow).toContainText("฿9,999,890.00");
  await expect(
    cashRow.getByRole("link", { name: "Cash", exact: true }),
  ).toHaveAttribute("href", /^\/wallets\/[0-9a-f-]+$/);
  await expect(wallets).toContainText("Total balance");
  await expect(wallets).toContainText("฿9,999,940.00");
  await expect(wallets).toContainText("1 archived wallet not shown");
  const walletsBox = await boxOf(wallets);
  expect(walletsBox.y).toBeGreaterThan(categoriesBox.y + categoriesBox.height);

  // The recent records as a compact table, the one just saved arriving with a fade.
  const recent = page.getByRole("region", { name: "Recent transactions" });
  const recentTable = recent.getByRole("table", {
    name: "Recent transactions",
  });
  await expect(recentTable.getByRole("columnheader")).toHaveText([
    "Date",
    "Category",
    "Wallet",
    "Amount",
  ]);
  await expect(recent.getByRole("button", { name: /page/ })).toHaveCount(0);
  const row = recentTable.locator("[data-saved]");
  await expect(row).toContainText("Uncategorized");
  await expect(row).toContainText("Cash");
  await expect(row).toContainText("−฿80.00");
  const recentBox = await boxOf(recent);
  expect(recentBox.y).toBeCloseTo(walletsBox.y, 0);
  expect(recentBox.height).toBeCloseTo(walletsBox.height, 0);
  expect(recentBox.x).toBeGreaterThan(walletsBox.x + walletsBox.width);
  expect(recentBox.width).toBeGreaterThan(walletsBox.width * 1.8);
  // Seven-digit balances fit the narrowest desktop grid as well as this one.
  await expectNoClippedMoney(page);
  await page.setViewportSize({ width: 1024, height: 900 });
  await expect(recentTable.getByRole("columnheader")).toHaveText([
    "Date",
    "Category",
    "Wallet",
    "Amount",
  ]);
  await expectNoClippedMoney(page);
  const beforeClick = page.url();
  await row.getByRole("link").click();
  expect(page.url()).toBe(beforeClick);
  const editDrawer = page.getByRole("dialog", { name: "Edit expense" });
  await expect(editDrawer).toBeVisible();
  await expect(editDrawer.getByLabel("Amount")).toHaveValue("80.00");
  await editDrawer.getByRole("button", { name: "Close" }).click();
  await expect(editDrawer).toHaveCount(0);

  await wallets.getByRole("link", { name: "Cash", exact: true }).click();
  await expect(page).toHaveURL(/\/wallets\/[0-9a-f-]+$/);
  await page.goto("/");
  await page.getByRole("link", { name: "View all transactions" }).click();
  await expect(page).toHaveURL(/\/transactions$/);
});

test("the desktop hero leads with Spendable, Set aside and Total beneath, when a Savings wallet exists", {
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
  const hero = page.getByRole("region", { name: "Spendable", exact: true });
  await expect(hero).toContainText("฿1,000.00");
  await expect(hero.getByRole("term")).toHaveText(["Set aside", "Total"]);
  await expect(hero.getByRole("definition")).toHaveText([
    "฿250.00",
    "฿1,250.00",
  ]);
  const wallets = page.getByRole("region", { name: "Wallets" });
  const everydayRow = wallets
    .locator("[data-wallet-row]")
    .filter({ hasText: "Everyday" });
  const rainyDayRow = wallets
    .locator("[data-wallet-row]")
    .filter({ hasText: "Rainy day" });
  await expect(everydayRow).toContainText("Cash");
  await expect(rainyDayRow).toContainText("Bank account");
  await expect(rainyDayRow).toContainText("Set aside");
  await rainyDayRow
    .getByRole("link", { name: "Rainy day", exact: true })
    .click();
  await expect(page).toHaveURL(/\/wallets\/[0-9a-f-]+$/);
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
