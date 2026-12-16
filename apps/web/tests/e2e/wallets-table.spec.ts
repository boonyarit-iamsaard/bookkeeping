import { expect, test } from "@playwright/test";
import { chooseOption } from "./helpers/choose-option";
import { createWalletThroughForm } from "./helpers/create-wallet";
import { seedWallets } from "./helpers/seed-wallets";
import { signUpFreshUser } from "./helpers/sign-up-fresh-user";
import { isDesktop } from "./helpers/viewport";

test.afterEach(async ({ page }) => {
  expect(
    (await page.pageErrors({ filter: "all" })).map((error) => error.stack),
  ).toEqual([]);
});

test("Wallets lists every wallet in a table with header chrome, footer bar, and row navigation", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "Phone keeps its card list");
  await signUpFreshUser(page);
  await createWalletThroughForm(page, {
    name: "Cash",
    openingAmount: "1000",
    openingDate: "2026-09-01",
  });
  await createWalletThroughForm(page, {
    name: "Old card",
    openingAmount: "50",
    openingDate: "2026-09-02",
  });
  await page.getByRole("link", { name: "Old card", exact: true }).click();
  await page.getByRole("link", { name: "Manage" }).click();
  await page
    .getByRole("button", { name: "Archive wallet", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Unarchive wallet", exact: true }),
  ).toBeVisible();

  await page.goto("/wallets");
  await expect(
    page.getByRole("heading", { name: "Wallets", level: 1 }),
  ).toBeVisible();
  // Desktop Wallets places New wallet in the top bar and keeps TitleBar free of duplicate CTAs.
  await expect(
    page.getByRole("banner").getByRole("link", { name: "New wallet" }),
  ).toBeVisible();
  await expect(
    page.getByRole("banner").getByRole("link", { name: "New transaction" }),
  ).toHaveCount(0);
  await expect(
    page.locator("main").getByRole("link", { name: "New wallet" }),
  ).toHaveCount(0);

  const table = page.getByRole("table", { name: "Wallets" });
  await expect(table.getByRole("columnheader")).toHaveText([
    "Wallet",
    "Type",
    "Held as",
    "Opened",
    "Balance",
    "Actions",
  ]);
  const cash = table.getByRole("row", { name: /^Cash/ });
  await expect(cash).toContainText("Spendable");
  await expect(cash).toContainText("1 Sep 2026");
  await expect(cash).toContainText("฿1,000.00");
  await expect(cash).not.toContainText("Archived");
  const oldCard = table.getByRole("row", { name: /Old card/ });
  await expect(oldCard).toContainText("Archived");
  await expect(oldCard).toContainText("2 Sep 2026");
  await expect(oldCard).toContainText("฿50.00");

  // Archived rows stay single-line ("Archived" pill inline) and match active row height.
  const [cashBox, oldCardBox] = await Promise.all([
    cash.boundingBox(),
    oldCard.boundingBox(),
  ]);
  expect(
    Math.abs((cashBox?.height ?? 0) - (oldCardBox?.height ?? 0)),
  ).toBeLessThanOrEqual(1);

  // Top 3-widget summary strip renders account-wide figures (including Set aside at ฿0.00 when 0 savings).
  const totalCard = page.getByRole("region", { name: "Total balance" });
  const spendableCard = page.getByRole("region", { name: "Spendable" });
  const setAsideCard = page.getByRole("region", { name: "Set aside" });
  await expect(totalCard).toContainText("฿1,050.00");
  await expect(totalCard).toContainText("2 wallets");
  await expect(spendableCard).toContainText("฿1,050.00");
  await expect(spendableCard).toContainText("2 spendable");
  await expect(setAsideCard).toContainText("฿0.00");
  await expect(setAsideCard).toContainText("0 savings");

  // Unfiltered footer shows count and pagination chrome without duplicate balances.
  await expect(page.getByText("2 wallets").last()).toBeVisible();
  await expect(page.getByText("Page 1 of 1")).toBeVisible();
  await expect(page.getByText("Matching balance")).toHaveCount(0);

  // The link is stretched over the row, so a click beside the name opens it too.
  await oldCard.click({ position: { x: 500, y: 10 } });
  await expect(page).toHaveURL(/\/wallets\/[0-9a-f-]+$/);
  await expect(
    page.getByRole("heading", { name: "Old card", level: 1 }),
  ).toBeVisible();

  await page.goto("/wallets");
  await page.getByRole("link", { name: "New wallet" }).click();
  await expect(page.getByRole("dialog", { name: "New wallet" })).toBeVisible();
  await expect(page).toHaveURL(/\/wallets$/);
});

test("Wallets loads without sample money, then offers only wallet creation when empty", {
  tag: "@matrix",
}, async ({ page }) => {
  await signUpFreshUser(page);
  await page.route(/\/v1\/wallets(\?.*)?$/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2_500));
    await route.continue();
  });

  await page.goto("/wallets");
  await expect(page.getByText("Loading your records…")).toBeAttached();
  await expect(page.getByText(/฿/)).toHaveCount(0);

  await expect(
    page.getByRole("heading", { name: "No wallets yet" }),
  ).toBeVisible();
  await expect(page.getByText(/฿/)).toHaveCount(0);
  await expect(page.getByRole("table")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Total balance" })).toHaveCount(
    0,
  );
  if (isDesktop(page)) {
    await expect(
      page.getByRole("banner").getByRole("link", { name: "New wallet" }),
    ).toBeVisible();
    await expect(
      page.getByRole("banner").getByRole("link", { name: "New transaction" }),
    ).toHaveCount(0);
    await expect(
      page.locator("main").getByRole("link", { name: "New wallet" }),
    ).toHaveCount(0);
  }
  await page.getByRole("link", { name: "Create your first wallet" }).click();
  if (isDesktop(page)) {
    await expect(
      page.getByRole("dialog", { name: "New wallet" }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/wallets$/);
  } else {
    await expect(page).toHaveURL(/\/wallets\/new$/);
    await expect(
      page.getByRole("heading", { name: "New wallet" }),
    ).toBeVisible();
  }
});

test("Wallets filters via toolbar, persists URL params, splits Savings balances, and handles empty/invalid states", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "Phone keeps its card list");
  await signUpFreshUser(page);
  await seedWallets(page, [
    {
      name: "Cash pouch",
      type: "cash",
      openingAmount: "100.00",
      openingDate: "2026-09-01",
    },
    {
      name: "Emergency fund",
      type: "bank_account",
      openingAmount: "500.00",
      openingDate: "2026-09-02",
      savings: true,
    },
    {
      name: "Old wallet",
      type: "e_wallet",
      openingAmount: "250.00",
      openingDate: "2026-09-03",
      archived: true,
    },
  ]);

  await page.goto("/wallets");
  const table = page.getByRole("table", { name: "Wallets" });
  const rows = table.locator("[data-wallet-row]");
  await expect(rows).toHaveCount(3);

  // Top 3 summary widgets show account-wide Spendable, Set aside, and Total balance (archived included).
  const totalCard = page.getByRole("region", { name: "Total balance" });
  const spendableCard = page.getByRole("region", { name: "Spendable" });
  const setAsideCard = page.getByRole("region", { name: "Set aside" });
  await expect(totalCard).toContainText("฿850.00");
  await expect(totalCard).toContainText("3 wallets");
  await expect(spendableCard).toContainText("฿350.00");
  await expect(spendableCard).toContainText("2 spendable");
  await expect(setAsideCard).toContainText("฿500.00");
  await expect(setAsideCard).toContainText("1 savings");
  await expect(page.getByText("3 wallets").last()).toBeVisible();
  await expect(page.getByText("Matching balance")).toHaveCount(0);

  // Filter via popover: Status, Type, Held as.
  const filtersButton = page.getByRole("button", { name: /^Filters/ });
  await expect(filtersButton).toHaveText("Filters");
  await filtersButton.click();
  const popover = page.getByRole("search", { name: "Filter wallets" });
  await chooseOption(popover.getByLabel("Status"), "Active");
  await expect(filtersButton).toHaveText("Filters · 1");
  await expect(page).toHaveURL(/status=active/);

  await chooseOption(popover.getByLabel("Type"), "Bank account");
  await expect(filtersButton).toHaveText("Filters · 2");
  await chooseOption(popover.getByLabel("Held as"), "Set aside");
  await expect(filtersButton).toHaveText("Filters · 3");
  await page.keyboard.press("Escape");

  // Active chips and Clear all appear in toolbarStart.
  const chips = page.getByRole("list", { name: "Active filters" });
  await expect(chips.getByRole("listitem")).toHaveCount(3);
  await expect(chips).toContainText("StatusActive");
  await expect(chips).toContainText("TypeBank account");
  await expect(chips).toContainText("Held asSet aside");
  await expect(page.getByRole("button", { name: "Clear all" })).toBeVisible();

  // Filtered footer switches to N of M wallets and Matching balance while top widgets stay account-wide.
  const summaryPair = (label: string) =>
    page.getByRole("term").filter({ hasText: label }).locator("..");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Emergency fund");
  await expect(page.getByText("1 of 3 wallets")).toBeVisible();
  await expect(summaryPair("Matching balance")).toContainText("฿500.00");
  await expect(totalCard).toContainText("฿850.00");
  await expect(spendableCard).toContainText("฿350.00");
  await expect(setAsideCard).toContainText("฿500.00");

  // Opening a wallet and navigating back preserves URL filters.
  await rows.first().getByRole("link", { name: "Emergency fund" }).click();
  await expect(page).toHaveURL(/\/wallets\/[0-9a-f-]+$/);
  await page.goBack();
  await expect(page).toHaveURL(/status=active/);
  await expect(page).toHaveURL(/type=bank_account/);
  await expect(page).toHaveURL(/heldAs=set_aside/);
  await expect(rows).toHaveCount(1);

  // Removing a single chip keeps the other filters; Clear all resets everything.
  await page
    .getByRole("button", { name: "Remove type filter: Bank account" })
    .click();
  await expect(chips.getByRole("listitem")).toHaveCount(2);
  await expect(filtersButton).toHaveText("Filters · 2");
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(rows).toHaveCount(3);
  await expect(filtersButton).toHaveText("Filters");
  await expect(page.getByText("Matching balance")).toHaveCount(0);

  // Zero-match filters keep the top widgets, table card, and toolbar visible with in-card Clear filters.
  await filtersButton.click();
  await chooseOption(popover.getByLabel("Status"), "Archived");
  await chooseOption(popover.getByLabel("Type"), "Cash");
  await page.keyboard.press("Escape");
  await expect(totalCard).toContainText("฿850.00");
  await expect(
    page.getByRole("heading", { name: "No matching wallets" }),
  ).toBeVisible();
  await expect(filtersButton).toBeVisible();
  await page.getByRole("link", { name: "Clear filters" }).click();
  await expect(rows).toHaveCount(3);

  // Invalid URL filter keeps top widgets, card, and toolbar visible with error notice and invalid chip.
  await page.goto("/wallets?status=bogus");
  await expect(totalCard).toContainText("฿850.00");
  await expect(page.getByText("Choose a valid status.")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Remove status filter: bogus" }),
  ).toHaveAccessibleDescription("Not a value Wallets accepts");
  await page.getByRole("link", { name: "Clear filters" }).click();
  await expect(rows).toHaveCount(3);
});

test("Wallets toggles and persists columns, sorts all 6 columns, and opens Manage from row menu", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "Phone keeps its card list");
  await signUpFreshUser(page);
  await seedWallets(page, [
    {
      name: "Cash",
      type: "cash",
      openingAmount: "300.00",
      openingDate: "2026-09-03",
    },
    {
      name: "Bank stash",
      type: "bank_account",
      openingAmount: "100.00",
      openingDate: "2026-09-01",
      savings: true,
    },
    {
      name: "App pay",
      type: "e_wallet",
      openingAmount: "200.00",
      openingDate: "2026-09-02",
    },
  ]);

  await page.goto("/wallets");
  const table = page.getByRole("table", { name: "Wallets" });
  const headers = table.locator("thead").getByRole("columnheader");
  const wallets = table.locator("[data-wallet-row]");
  await expect(page.getByLabel("Rows per page")).toHaveText("10");

  // Columns menu: Opening balance hidden by default, Wallet & Balance fixed.
  await page.getByRole("button", { name: "Columns" }).click();
  const menu = page.getByRole("menu");
  await expect(
    menu.getByRole("menuitemcheckbox", { name: "Wallet" }),
  ).toBeDisabled();
  await expect(
    menu.getByRole("menuitemcheckbox", { name: "Balance", exact: true }),
  ).toBeDisabled();
  await expect(
    menu.getByRole("menuitemcheckbox", { name: "Opening balance" }),
  ).toHaveAttribute("aria-checked", "false");
  await menu.getByRole("menuitemcheckbox", { name: "Opening balance" }).click();
  await menu.getByRole("menuitemcheckbox", { name: "Type" }).click();
  await page.keyboard.press("Escape");

  const customizedHeaders = [
    "Wallet",
    "Held as",
    "Opened",
    "Opening balance",
    "Balance",
    "Actions",
  ];
  await expect(headers).toHaveText(customizedHeaders);
  await page.reload();
  await expect(headers).toHaveText(customizedHeaders);

  // Restore Type so all 6 columns can be sorted.
  await page.getByRole("button", { name: "Columns" }).click();
  await menu.getByRole("menuitemcheckbox", { name: "Type" }).click();
  await page.keyboard.press("Escape");
  await expect(headers).toHaveText([
    "Wallet",
    "Type",
    "Held as",
    "Opened",
    "Opening balance",
    "Balance",
    "Actions",
  ]);

  await table.getByRole("button", { name: "Wallet", exact: true }).click();
  await expect(wallets).toHaveText([/^App pay/, /^Bank stash/, /^Cash/]);

  await table.getByRole("button", { name: "Type", exact: true }).click();
  await expect(wallets).toHaveText([/^Bank stash/, /^Cash/, /^App pay/]);

  await table.getByRole("button", { name: "Held as", exact: true }).click();
  await expect(wallets.first()).toContainText("Bank stash");
  await table.getByRole("button", { name: "Held as", exact: true }).click();
  await expect(wallets.last()).toContainText("Bank stash");

  await table.getByRole("button", { name: "Opened", exact: true }).click();
  await expect(wallets).toHaveText([/^Cash/, /^App pay/, /^Bank stash/]);

  // Single-line metadata cells: Bank account (two words) stays the same row height as Cash (one word).
  const [cashRowBox, bankRowBox] = await Promise.all([
    wallets.filter({ hasText: /^Cash/ }).boundingBox(),
    wallets.filter({ hasText: /^Bank stash/ }).boundingBox(),
  ]);
  expect(
    Math.abs((cashRowBox?.height ?? 0) - (bankRowBox?.height ?? 0)),
  ).toBeLessThanOrEqual(1);
  // Type is a hue chip; Held as badges only Set aside, Spendable kept for screen readers.
  const bankRow = wallets.filter({ hasText: /^Bank stash/ });
  await expect(bankRow.locator('[data-hue="sky"]')).toHaveText("Bank account");
  await expect(bankRow).toContainText("Set aside");
  const cashRow = wallets.filter({ hasText: /^Cash/ });
  await expect(cashRow.locator('[data-hue="teal"]')).toHaveText("Cash");
  await expect(cashRow.getByText("Spendable", { exact: true })).toHaveClass(
    /sr-only/,
  );
  const [typeHeader, heldAsHeader] = await Promise.all([
    table.getByRole("button", { name: "Type", exact: true }).boundingBox(),
    table.getByRole("button", { name: "Held as", exact: true }).boundingBox(),
  ]);
  expect((typeHeader?.x ?? 0) + (typeHeader?.width ?? 0)).toBeLessThanOrEqual(
    heldAsHeader?.x ?? 0,
  );

  await table
    .getByRole("button", { name: "Opening balance", exact: true })
    .click();
  await expect(wallets).toHaveText([/^Cash/, /^App pay/, /^Bank stash/]);

  await table.getByRole("button", { name: "Balance", exact: true }).click();
  await expect(wallets).toHaveText([/^Cash/, /^App pay/, /^Bank stash/]);
  await table.getByRole("button", { name: "Balance", exact: true }).click();
  await expect(wallets).toHaveText([/^Bank stash/, /^App pay/, /^Cash/]);

  // Row actions menu: Open navigates to the wallet detail screen, Manage opens the wallet drawer in place.
  await table.getByRole("button", { name: "Actions for Cash" }).click();
  await page.getByRole("menuitem", { name: "Open" }).click();
  await expect(page).toHaveURL(/\/wallets\/[0-9a-f-]+$/);
  await expect(
    page.getByRole("heading", { name: "Cash", level: 1 }),
  ).toBeVisible();
  await page.goBack();

  await table.getByRole("button", { name: "Actions for Bank stash" }).click();
  await page.getByRole("menuitem", { name: "Manage" }).click();
  await expect(page).toHaveURL(/\/wallets$/);

  await page.setViewportSize({ width: 1024, height: 800 });
  // One column in the drawer: the opening fields lead and Savings wallet sits below them.
  const manageDrawer = page.getByRole("dialog", { name: "Bank stash" });
  await expect(manageDrawer).toBeVisible();
  const opening = manageDrawer.getByLabel("Opening balance", { exact: true });
  const savings = manageDrawer.getByRole("heading", { name: "Savings wallet" });
  await expect(opening).toBeVisible();
  const [above, below] = await Promise.all([
    opening.boundingBox(),
    savings.boundingBox(),
  ]);
  expect(below?.y).toBeGreaterThan((above?.y ?? 0) + (above?.height ?? 0));
});
