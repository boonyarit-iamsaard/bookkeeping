import { expect, test } from "@playwright/test";
import { expectInOrder } from "./helpers/expect-in-order";
import { seedWallets } from "./helpers/seed-wallets";
import { signUpFreshUser } from "./helpers/sign-up-fresh-user";
import { isDesktop } from "./helpers/viewport";

test.setTimeout(120_000);
const ROUND_TRIP = { timeout: 20_000 };

test.afterEach(async ({ page }) => {
  expect(
    (await page.pageErrors({ filter: "all" })).map((error) => error.stack),
  ).toEqual([]);
});

test("desktop Wallet management drawer from wallet page: load recovery, toggles, dirty dismissal, Save, and Delete", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "The desktop wallet drawer is desktop-only");
  await signUpFreshUser(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await seedWallets(page, [
    {
      name: "Rainy day",
      type: "bank_account",
      openingAmount: "500.00",
      openingDate: "2026-09-01",
    },
    {
      name: "Typo",
      type: "cash",
      openingAmount: "10.00",
      openingDate: "2026-09-01",
    },
  ]);

  await page.goto("/wallets");
  await page.getByRole("link", { name: "Rainy day", exact: true }).click();
  await expect(page).toHaveURL(/\/wallets\/[0-9a-f-]+$/);
  const walletUrl = page.url();
  const walletId = walletUrl.split("/").at(-1);

  const manageLink = page.getByRole("link", { name: "Manage" });
  await expect(manageLink).toHaveAttribute(
    "href",
    `/wallets/${walletId}/manage`,
  );

  // Clicking Manage opens the drawer in place without changing the URL.
  await manageLink.click();
  await expect(page).toHaveURL(walletUrl);
  const drawer = page.getByRole("dialog", { name: "Rainy day" });
  await expect(drawer).toBeVisible();

  // Geometry and single-column body order.
  const box = await drawer.boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(479);
  expect(box?.width).toBeLessThanOrEqual(480.5);
  const balance = drawer.getByRole("region", { name: "Wallet balance" });
  const openingHeading = drawer.getByRole("heading", {
    name: "Correct opening balance",
  });
  await expect(
    drawer.getByText(
      /recalculates closing balances while retaining internal change history/i,
    ),
  ).toBeVisible();
  const amount = drawer.getByLabel("Opening balance", { exact: true });
  const date = drawer.getByLabel("Opening date");
  const savings = drawer.getByRole("heading", { name: "Savings wallet" });
  const archive = drawer.getByRole("heading", { name: "Archive wallet" });
  const remove = drawer.getByRole("button", { name: "Delete wallet…" });
  await expectInOrder([
    balance,
    openingHeading,
    amount,
    date,
    savings,
    archive,
    remove,
  ]);
  const footer = drawer.locator("footer");
  const preview = drawer.getByRole("region", { name: "Balance after saving" });
  await expect(footer.getByRole("button", { name: "Close" })).toBeVisible();
  await expect(preview).toHaveCount(0);

  // Savings wallet and Archive apply immediately, keep the drawer open, report in their own sections,
  // and refresh the screen behind; scrim dismissal remains allowed after toggles alone.
  await drawer
    .getByRole("button", { name: "Mark as a Savings wallet" })
    .click();
  await expect(
    drawer.getByRole("region", { name: "Savings wallet" }).getByRole("status"),
  ).toContainText("Marked as a Savings wallet", ROUND_TRIP);
  await expect(balance).toContainText("Savings");
  await drawer
    .getByRole("button", { name: "Archive wallet", exact: true })
    .click();
  await expect(
    drawer.getByRole("button", { name: "Unarchive wallet", exact: true }),
  ).toBeVisible(ROUND_TRIP);
  await expect(
    drawer.getByRole("region", { name: "Archive wallet" }).getByRole("status"),
  ).toContainText("Wallet archived.");
  await expect(balance).toContainText("Archived");
  await expect(footer.getByRole("button", { name: "Close" })).toBeVisible();

  // Toggles alone do not mark the drawer dirty, so clicking the scrim closes it;
  // the wallet page behind reflects both toggles.
  await page.mouse.click(200, 400);
  await expect(drawer).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "Current balance" }),
  ).toContainText("Savings · Archived");

  // Editing an opening field marks the drawer dirty, switches Close to Cancel, shows live preview,
  // and blocks scrim click; equal value clears dirty and reverts to Close.
  await manageLink.click();
  await expect(drawer).toBeVisible();
  await amount.fill("550");
  await expect(footer.getByRole("button", { name: "Cancel" })).toBeVisible();
  await expect(preview).toContainText("฿500.00");
  await expect(preview).toContainText("฿550.00");
  await page.mouse.click(200, 400);
  await expect(drawer).toBeVisible();
  await amount.fill("500");
  await expect(footer.getByRole("button", { name: "Close" })).toBeVisible();
  await expect(preview).toHaveCount(0);
  await page.mouse.click(200, 400);
  await expect(drawer).toHaveCount(0);

  // Dirty drawer still closes via ✕, Cancel, and Escape.
  await manageLink.click();
  await amount.fill("550");
  await drawer.getByRole("button", { name: "Close" }).click();
  await expect(drawer).toHaveCount(0);

  await manageLink.click();
  await amount.fill("550");
  await drawer.getByRole("button", { name: "Cancel" }).click();
  await expect(drawer).toHaveCount(0);

  await manageLink.click();
  await amount.fill("550");
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);

  // Opening correction refusal shows inside the drawer and keeps it open.
  await manageLink.click();
  await amount.fill("abc");
  await expect(preview).toHaveCount(0);
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(drawer.getByRole("alert")).toBeVisible(ROUND_TRIP);
  await expect(drawer).toBeVisible();

  // Valid Opening correction closes the drawer, refreshes the wallet page, and shows floating notice.
  await amount.fill("525.50");
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(drawer).toHaveCount(0, ROUND_TRIP);
  await expect(page).toHaveURL(walletUrl);
  await expect(
    page.getByRole("region", { name: "Current balance" }),
  ).toContainText("฿525.50");
  await expect(
    page.getByRole("status").filter({ hasText: "Opening balance corrected." }),
  ).toBeVisible();

  // Refused Delete (wallet has change history) stays inside the drawer.
  await manageLink.click();
  await remove.click();
  await drawer.getByRole("button", { name: "Delete permanently" }).click();
  await expect(drawer.getByRole("alert")).toContainText(
    "retained transaction or change history",
    ROUND_TRIP,
  );
  await expect(drawer).toBeVisible();
  await footer.getByRole("button", { name: "Close" }).click();

  // Accepted Delete from a wallet's own page closes drawer, navigates to /wallets, and shows notice.
  await page.goto("/wallets");
  await page.getByRole("link", { name: "Typo", exact: true }).click();
  await expect(page).toHaveURL(/\/wallets\/[0-9a-f-]+$/);
  await page.getByRole("link", { name: "Manage" }).click();
  const typoDrawer = page.getByRole("dialog", { name: "Typo" });
  await typoDrawer.getByRole("button", { name: "Delete wallet…" }).click();
  await typoDrawer.getByRole("button", { name: "Delete permanently" }).click();
  await expect(typoDrawer).toHaveCount(0, ROUND_TRIP);
  await expect(page).toHaveURL(/\/wallets$/, ROUND_TRIP);
  await expect(
    page.getByRole("status").filter({ hasText: "Wallet deleted." }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Typo", exact: true }),
  ).toHaveCount(0);
});

test("desktop Wallet management drawer from Wallets row menu refreshes table in place and never stacks with transaction drawer", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "The desktop wallet drawer is desktop-only");
  await signUpFreshUser(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await seedWallets(page, [
    {
      name: "Daily cash",
      type: "cash",
      openingAmount: "100.00",
      openingDate: "2026-09-01",
    },
    {
      name: "Mistake cash",
      type: "cash",
      openingAmount: "50.00",
      openingDate: "2026-09-01",
    },
    {
      name: "Bank stash",
      type: "bank_account",
      openingAmount: "200.00",
      openingDate: "2026-09-01",
    },
  ]);

  await page.goto("/wallets?type=cash");
  const table = page.getByRole("table", { name: "Wallets" });
  await expect(table.locator("[data-wallet-row]")).toHaveCount(2);

  // Load error stays inside the drawer with Try again.
  const walletDetailRoute = (url: URL) =>
    /^\/v1\/wallets\/[0-9a-f-]+$/.test(url.pathname);
  await page.route(walletDetailRoute, (route) =>
    route.fulfill({ status: 500 }),
  );
  await table.getByRole("button", { name: "Actions for Daily cash" }).click();
  await page.getByRole("menuitem", { name: "Manage" }).click();
  await expect(page).toHaveURL(/\/wallets\?type=cash$/);

  const drawer = page.getByRole("dialog", { name: "Daily cash" });
  await expect(
    drawer.getByText(
      "This wallet could not load. Try again; nothing has been saved.",
    ),
  ).toBeVisible(ROUND_TRIP);
  await page.unroute(walletDetailRoute);
  await drawer.getByRole("button", { name: "Try again" }).click();
  await expect(
    drawer.getByLabel("Opening balance", { exact: true }),
  ).toBeVisible(ROUND_TRIP);

  // Savings toggle updates table row and Set aside summary in place.
  await drawer
    .getByRole("button", { name: "Mark as a Savings wallet" })
    .click();
  await expect(
    drawer.getByRole("region", { name: "Savings wallet" }).getByRole("status"),
  ).toContainText("Marked as a Savings wallet", ROUND_TRIP);
  await page.mouse.click(200, 400);
  await expect(drawer).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Set aside" })).toContainText(
    "฿100.00",
  );
  await expect(
    table.locator("[data-wallet-row]").filter({ hasText: "Daily cash" }),
  ).toContainText("Set aside");

  // Delete a fresh wallet from table: closes drawer, refreshes table in place keeping filter, and shows notice.
  await table.getByRole("button", { name: "Actions for Mistake cash" }).click();
  await page.getByRole("menuitem", { name: "Manage" }).click();
  const mistakeDrawer = page.getByRole("dialog", { name: "Mistake cash" });
  await expect(mistakeDrawer).toBeVisible();
  await mistakeDrawer.getByRole("button", { name: "Delete wallet…" }).click();
  await mistakeDrawer
    .getByRole("button", { name: "Delete permanently" })
    .click();
  await expect(mistakeDrawer).toHaveCount(0, ROUND_TRIP);
  await expect(page).toHaveURL(/\/wallets\?type=cash$/);
  await expect(
    page.getByRole("status").filter({ hasText: "Wallet deleted." }),
  ).toBeVisible();
  await expect(table.locator("[data-wallet-row]")).toHaveCount(1);
  await expect(
    table.locator("[data-wallet-row]").filter({ hasText: "Mistake cash" }),
  ).toHaveCount(0);

  // Mutual exclusion: opening New transaction closes an open Wallet drawer.
  await page.goto("/wallets");
  await page.getByRole("link", { name: "Bank stash", exact: true }).click();
  await expect(page).toHaveURL(/\/wallets\/[0-9a-f-]+$/);
  await page.getByRole("link", { name: "Manage" }).click();
  await expect(page.getByRole("dialog", { name: "Bank stash" })).toBeVisible();
  await page
    .locator("a[href^='/transactions/new']")
    .evaluate((link: HTMLElement) => link.click());
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(
    page.getByRole("dialog", { name: "New transaction" }),
  ).toBeVisible();
});
