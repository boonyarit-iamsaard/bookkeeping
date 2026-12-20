import { randomUUID } from "node:crypto";
import { APP_TIME_ZONE, todayIn } from "@bookkeeping/domain/dates";
import type { Locator } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { z } from "zod";
import { createWalletThroughForm } from "./helpers/create-wallet";
import { expectNoClippedMoney } from "./helpers/expect-unclipped";
import { monthsOf, recordThroughForm } from "./helpers/home-desktop";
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

test.afterEach(async ({ page }) => {
  expect(
    (await page.pageErrors({ filter: "all" })).map((error) => error.stack),
  ).toEqual([]);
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
