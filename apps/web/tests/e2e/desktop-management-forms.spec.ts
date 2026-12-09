import { randomUUID } from "node:crypto";
import { APP_TIME_ZONE, addDays, todayIn } from "@bookkeeping/domain/dates";
import type { Locator } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { seedWallets } from "./helpers/seed-wallets";
import { signUpFreshUser } from "./helpers/sign-up-fresh-user";
import { isDesktop } from "./helpers/viewport";

// From 1024px New wallet opens in the right-hand entry drawer and the category
// and tag forms in dialogs; each has a scrolling body and a pinned Cancel and Save.

test.setTimeout(120_000);
const ROUND_TRIP = { timeout: 20_000 };
const today = todayIn({ timeZone: APP_TIME_ZONE });

test.afterEach(async ({ page }) => {
  expect(
    (await page.pageErrors({ filter: "all" })).map((error) => error.stack),
  ).toEqual([]);
});

/** Each field sits below the one before it, in one column. */
async function expectOneColumn(fields: readonly Locator[]): Promise<void> {
  const boxes = await Promise.all(fields.map((field) => field.boundingBox()));
  for (const [index, box] of boxes.entries()) {
    expect(box).not.toBeNull();
    const previous = boxes[index - 1];
    if (box && previous) {
      expect(box.y).toBeGreaterThan(previous.y + previous.height - 1);
      expect(Math.abs(box.x - previous.x)).toBeLessThan(2);
    }
  }
}

/** The New wallet fields, top to bottom. */
function walletFields(scope: Locator): Locator[] {
  return [
    scope.getByLabel("Name"),
    scope.getByRole("radiogroup", { name: "Type" }),
    scope.getByRole("radiogroup", { name: "Savings wallet" }),
    scope.getByLabel("Opening balance"),
    scope.getByLabel("Opening date"),
  ];
}

async function expectHeight(field: Locator, height: number): Promise<void> {
  expect((await field.boundingBox())?.height).toBeCloseTo(height, 0);
}

test("New wallet opens in the right-hand drawer as one column, dismisses safely, and highlights the saved wallet", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "The desktop wallet drawer is desktop-only");
  await signUpFreshUser(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/wallets");
  const drawer = page.getByRole("dialog", { name: "New wallet" });
  const open = page
    .getByRole("banner")
    .getByRole("link", { name: "New wallet" });

  // The empty state opens the drawer over Wallets, with the URL unchanged.
  await page.getByRole("link", { name: "Create your first wallet" }).click();
  await expect(drawer.getByLabel("Name")).toBeFocused();
  await expect(page).toHaveURL(/\/wallets$/);
  const box = await drawer.boundingBox();
  expect(box?.width).toBeCloseTo(480, 0);
  expect(Math.round((box?.x ?? 0) + (box?.width ?? 0))).toBe(
    await page.evaluate(() =>
      Math.round(document.body.getBoundingClientRect().right),
    ),
  );
  await expectOneColumn(walletFields(drawer));
  await expectHeight(drawer.getByLabel("Name"), 40);
  await expectHeight(drawer.getByLabel("Opening balance"), 48);
  await expect(drawer.getByText(/Balance after/)).toHaveCount(0);

  // With the window too short for the fields, only they scroll.
  await page.setViewportSize({ width: 1280, height: 480 });
  await expect(drawer.getByRole("button", { name: "Cancel" })).toBeInViewport();
  await expect(
    drawer.getByRole("button", { name: "Create wallet" }),
  ).toBeInViewport();
  await page.setViewportSize({ width: 1280, height: 800 });

  // Untouched, a scrim click closes it; ✕, Escape, and Cancel always do.
  await page.mouse.click(200, 400);
  await expect(drawer).toHaveCount(0);
  await open.click();
  await drawer.getByRole("button", { name: "Close" }).click();
  await expect(drawer).toHaveCount(0);
  await open.click();
  await expect(drawer.getByLabel("Name")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await open.click();
  await drawer.getByLabel("Name").fill("Bank");
  await page.mouse.click(200, 400);
  await expect(drawer).toBeVisible();
  await drawer.getByRole("button", { name: "Cancel" }).click();
  await expect(drawer).toHaveCount(0);

  // Escape in the open date picker closes only the picker.
  await open.click();
  await drawer.getByLabel("Opening date").click();
  await expect(page.getByRole("grid")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("grid")).toHaveCount(0);
  await expect(drawer).toBeVisible();

  // Enter saves: the drawer closes onto Wallets, which highlights the new row.
  await drawer.getByLabel("Name").fill("Bank");
  await drawer.getByLabel("Opening balance").fill("200");
  await drawer.getByLabel("Name").press("Enter");
  await expect(drawer).toHaveCount(0, ROUND_TRIP);
  await expect(page).toHaveURL(/\/wallets$/);
  await expect(
    page.locator("[data-wallet-row]").filter({ hasText: "Bank" }),
  ).toHaveAttribute("data-saved", "true");
  await expect(page.getByText("Wallet created.")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "View wallet" })).toHaveCount(0);

  // A filter that hides the new wallet leaves a View wallet notice instead.
  await page.goto("/wallets?type=bank_account");
  await open.click();
  await drawer.getByLabel("Name").fill("Pocket");
  await drawer.getByLabel("Opening balance").fill("50");
  await drawer.getByRole("button", { name: "Create wallet" }).click();
  await expect(drawer).toHaveCount(0, ROUND_TRIP);
  const viewWallet = page.getByRole("link", { name: "View wallet" });
  await viewWallet.click();
  await expect(
    page.getByRole("heading", { name: "Pocket", level: 1 }),
  ).toBeVisible();
  await expect(viewWallet).toHaveCount(0);

  // Leaving the screen closes the drawer.
  await page.goBack();
  await open.click();
  await expect(drawer).toBeVisible();
  await page.goForward();
  await expect(drawer).toHaveCount(0);
});

test("a refused New wallet stays in the drawer with its message", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "The desktop wallet drawer is desktop-only");
  await signUpFreshUser(page);
  await page.goto("/wallets");
  // The browser's day runs ahead of the API's, so its today is the API's future.
  await page.clock.setFixedTime(
    new Date(`${addDays(today, 1)}T12:00:00+07:00`),
  );
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.getByRole("link", { name: "Create your first wallet" }).click();
  const drawer = page.getByRole("dialog", { name: "New wallet" });
  await drawer.getByLabel("Name").fill("Cash");
  await drawer.getByLabel("Opening balance").fill("10");
  await drawer.getByRole("button", { name: "Create wallet" }).click();
  await expect(
    drawer.getByText("Opening date cannot be in the future"),
  ).toBeVisible(ROUND_TRIP);
  await expect(drawer.getByLabel("Name")).toHaveValue("Cash");
});

test("a new wallet saved past the first page turns the table to its page", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "The desktop wallet drawer is desktop-only");
  await signUpFreshUser(page);
  await seedWallets(
    page,
    Array.from({ length: 10 }, (_, index) => ({
      name: `Wallet ${String(index + 1).padStart(2, "0")}`,
      type: "cash" as const,
      openingAmount: "1",
      openingDate: today,
    })),
  );
  await page.goto("/wallets");
  await expect(page.locator("[data-wallet-row]")).toHaveCount(10);
  await page
    .getByRole("banner")
    .getByRole("link", { name: "New wallet" })
    .click();
  const drawer = page.getByRole("dialog", { name: "New wallet" });
  await drawer.getByLabel("Name").fill("Wallet 11");
  await drawer.getByLabel("Opening balance").fill("1");
  await drawer.getByRole("button", { name: "Create wallet" }).click();
  await expect(drawer).toHaveCount(0, ROUND_TRIP);
  await expect(
    page.locator("[data-wallet-row]").filter({ hasText: "Wallet 11" }),
  ).toHaveAttribute("data-saved", "true", ROUND_TRIP);
  await expect(page.getByRole("link", { name: "View wallet" })).toHaveCount(0);
});

test("a direct New wallet URL shows the same single column in a centered 30rem card", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "The desktop wallet form is desktop-only");
  await signUpFreshUser(page);
  await page.goto("/wallets/new");
  const main = page.locator("main");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const card = main.locator("form");
  const [cardBox, mainBox] = await Promise.all([
    card.boundingBox(),
    main.boundingBox(),
  ]);
  expect(cardBox?.width).toBeCloseTo(480, 0);
  const cardCenter = (cardBox?.x ?? 0) + (cardBox?.width ?? 0) / 2;
  const mainCenter = (mainBox?.x ?? 0) + (mainBox?.width ?? 0) / 2;
  expect(Math.abs(cardCenter - mainCenter)).toBeLessThan(2);
  await expectOneColumn(walletFields(main));
  await expectHeight(main.getByLabel("Opening balance"), 48);
  // One Cancel, in the form's foot rather than the title bar.
  await expect(page.getByRole("link", { name: "Cancel" })).toHaveCount(1);

  await main.getByLabel("Name").fill("Cash");
  await main.getByLabel("Opening balance").fill("50");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/wallets(\?|$)/);

  await page.goto("/wallets/new");
  await expect(main.getByLabel("Name")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/wallets$/);
});

test("the Edit category drawer pins Cancel and Save and saves on Enter", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "The desktop edit form is desktop-only");
  await signUpFreshUser(page);
  await page.goto("/categories");
  const categories = page.getByRole("table", { name: "Categories" });
  const dialog = page.getByRole("dialog", { name: "Edit category" });

  await categories
    .getByRole("button", { name: "Groceries", exact: true })
    .click();
  await expect(dialog.getByLabel("Name")).toBeFocused();
  await expect(
    dialog.getByRole("button", { name: "Save", exact: true }),
  ).toBeDisabled();
  await page.setViewportSize({ width: 1280, height: 480 });
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeInViewport();
  await expect(
    dialog.getByRole("button", { name: "Save", exact: true }),
  ).toBeInViewport();
  await page.setViewportSize({ width: 1280, height: 800 });

  await dialog.getByLabel("Name").fill("Supermarket");
  await expect(
    dialog.getByRole("button", { name: "Save", exact: true }),
  ).toBeEnabled();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden(ROUND_TRIP);
  await expect(
    categories.getByRole("button", { name: "Supermarket", exact: true }),
  ).toBeVisible();

  await categories
    .getByRole("button", { name: "Supermarket", exact: true })
    .click();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await categories
    .getByRole("button", { name: "Supermarket", exact: true })
    .click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
});

test("the Edit tag dialog pins Cancel and Save and saves on Enter", {
  tag: "@matrix",
}, async ({ page, baseURL }) => {
  test.skip(!isDesktop(page), "The desktop edit form is desktop-only");
  await signUpFreshUser(page);
  const created = await page.request.post(
    `${process.env.VITE_API_ORIGIN}/v1/tags`,
    {
      headers: { origin: baseURL ?? "", "idempotency-key": randomUUID() },
      data: { name: "Coffee" },
    },
  );
  expect(created.ok()).toBe(true);
  await page.goto("/tags");
  const tags = page.getByRole("table", { name: "Tags", exact: true });
  const dialog = page.getByRole("dialog", { name: "Edit tag", exact: true });

  await tags.getByRole("button", { name: "Coffee", exact: true }).click();
  await expect(dialog.getByLabel("Name", { exact: true })).toBeFocused();
  // Nothing changed yet, so Save waits.
  await expect(
    dialog.getByRole("button", { name: "Save name" }),
  ).toBeDisabled();
  await page.setViewportSize({ width: 1280, height: 480 });
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeInViewport();
  await expect(
    dialog.getByRole("button", { name: "Save name" }),
  ).toBeInViewport();
  await page.setViewportSize({ width: 1280, height: 800 });

  await dialog.getByLabel("Name", { exact: true }).fill("Espresso");
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden(ROUND_TRIP);
  await expect(page.getByRole("status")).toHaveText("Coffee is now Espresso.");

  await tags.getByRole("button", { name: "Espresso", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await tags.getByRole("button", { name: "Espresso", exact: true }).click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
});
