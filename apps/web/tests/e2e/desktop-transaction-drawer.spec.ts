import { APP_TIME_ZONE, addDays, todayIn } from "@bookkeeping/domain/dates";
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

const today = todayIn({ timeZone: APP_TIME_ZONE });

test("desktop New transaction drawer geometry, dismissal, pickers, and load error recovery", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "The desktop entry drawer is desktop-only");
  await signUpFreshUser(page);
  await createWalletThroughForm(page, {
    name: "Cash",
    openingAmount: "1000",
    openingDate: addDays(today, -3),
  });

  await page.goto("/transactions");
  const plus = page
    .getByRole("banner")
    .getByRole("link", { name: "New transaction" });

  // Load error stays contained inside the drawer and recovers on Try again.
  await page.route(/\/v1\/transactions\/entry-defaults$/, (route) =>
    route.fulfill({ status: 500 }),
  );
  await plus.click();
  const drawer = page.getByRole("dialog", { name: "New transaction" });
  await expect(
    drawer.getByText(
      "This entry could not load. Try again; nothing has been saved.",
    ),
  ).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Nothing recorded yet")).toBeVisible();
  await page.unroute(/\/v1\/transactions\/entry-defaults$/);
  await drawer.getByRole("button", { name: "Try again" }).click();
  await expect(drawer.getByLabel("Amount")).toBeFocused();

  // Geometry: 30rem (480px) fixed width, 100dvh flush to the right edge, 24px left corners,
  // pinned header and footer.
  await page.setViewportSize({ width: 1280, height: 800 });
  const rightEdge = await page.evaluate(() =>
    Math.round(document.body.getBoundingClientRect().right),
  );
  const box = await drawer.boundingBox();
  expect(box?.width).toBeLessThanOrEqual(480.5);
  expect(box?.width).toBeGreaterThanOrEqual(479);
  expect(box?.height).toBeLessThanOrEqual(800.5);
  expect(box?.height).toBeGreaterThanOrEqual(799);
  expect(Math.round((box?.x ?? 0) + (box?.width ?? 0))).toBe(rightEdge);
  const corners = await drawer.evaluate((el) => {
    const style = getComputedStyle(el);
    return {
      topLeft: Number.parseFloat(style.borderTopLeftRadius),
      bottomLeft: Number.parseFloat(style.borderBottomLeftRadius),
      topRight: Number.parseFloat(style.borderTopRightRadius),
    };
  });
  expect(corners.topLeft).toBe(24);
  expect(corners.bottomLeft).toBe(24);
  expect(corners.topRight).toBe(0);

  // Untouched: scrim click, ✕, Cancel, and Escape close the drawer.
  await page.mouse.click(200, 400);
  await expect(drawer).toHaveCount(0);

  await plus.click();
  await expect(drawer).toBeVisible();
  await drawer.getByRole("button", { name: "Close" }).click();
  await expect(drawer).toHaveCount(0);

  await plus.click();
  await drawer.getByLabel("Amount").fill("25");
  // Dirty: scrim click is ignored.
  await page.mouse.click(200, 400);
  await expect(drawer).toBeVisible();
  // Dirty: Escape still closes.
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);

  // Escape while a picker popover (Category, Tags, Wallet, Date) is open closes only the popover.
  await plus.click();
  const categoryTrigger = drawer.getByRole("button", { name: /^Category/ });
  await categoryTrigger.click();
  await expect(page.getByRole("listbox", { name: "Category" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox", { name: "Category" })).toHaveCount(0);
  await expect(categoryTrigger).toBeFocused();
  await expect(drawer).toBeVisible();

  const tagsTrigger = drawer.getByRole("button", { name: /^Tags/ });
  await tagsTrigger.click();
  await expect(page.getByRole("listbox", { name: "Tags" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox", { name: "Tags" })).toHaveCount(0);
  await expect(tagsTrigger).toBeFocused();
  await expect(drawer).toBeVisible();

  const walletTrigger = drawer.getByLabel("Wallet", { exact: true });
  await walletTrigger.click();
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(walletTrigger).toBeFocused();
  await expect(drawer).toBeVisible();

  const dateTrigger = drawer.getByLabel("Date", { exact: true });
  await dateTrigger.click();
  await expect(page.getByRole("grid")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("grid")).toHaveCount(0);
  await expect(dateTrigger).toBeFocused();
  await expect(drawer).toBeVisible();

  // Creating a new category via "New category…" opens above the drawer and selects it on save.
  await categoryTrigger.click();
  await page
    .getByRole("listbox", { name: "Category" })
    .getByRole("option", { name: "New category…" })
    .click();
  const createCategory = page.getByRole("dialog", {
    name: "New expense category",
  });
  await expect(createCategory).toBeVisible();
  await createCategory.getByLabel("Name", { exact: true }).fill("Coffee");
  await createCategory.getByRole("button", { name: "Save category" }).click();
  await expect(createCategory).toHaveCount(0);
  await expect(categoryTrigger).toContainText("Coffee");

  // Navigating to another route (e.g. browser Back) automatically closes an open drawer.
  await drawer.getByRole("button", { name: "Close" }).click();
  await expect(drawer).toHaveCount(0);
  await page
    .getByRole("navigation", { name: "Primary" })
    .getByRole("link", { name: "Reports" })
    .click();
  await expect(page).toHaveURL(/\/reports$/);
  await plus.click();
  await expect(drawer).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/transactions$/);
  await expect(drawer).toHaveCount(0);
});

test("desktop New transaction drawer refreshes in place and shows floating Saved notice when off-screen or off-page", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "The desktop entry drawer is desktop-only");
  await signUpFreshUser(page);
  await createWalletThroughForm(page, {
    name: "Cash",
    openingAmount: "1000",
    openingDate: addDays(today, -3),
  });

  // Opened from Reports: saving closes the drawer, stays on /reports, and shows floating Saved notice,
  // which retires when navigating to another route.
  await page.goto("/reports");
  const plus = page
    .getByRole("banner")
    .getByRole("link", { name: "New transaction" });
  await plus.click();
  const drawer = page.getByRole("dialog", { name: "New transaction" });
  await drawer.getByLabel("Amount").fill("42");
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  await expect(page).toHaveURL(/\/reports$/);
  const savedNotice = page.getByText("Saved.");
  await expect(savedNotice).toBeVisible();

  // Navigating to filtered Transactions retires the Saved notice.
  await page.goto("/transactions?type=income");
  await expect(savedNotice).toHaveCount(0);

  // Saving an expense while filtered to Income keeps the filter and shows the floating Saved notice
  // because the new row is off-filter.
  await plus.click();
  await drawer.getByLabel("Amount").fill("19");
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  await expect(page).toHaveURL(/\/transactions\?type=income$/);
  await expect(page.getByText("Saved.")).toBeVisible();
});
