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
  // Dirty: scrim click is ignored and surfaces the blocked-dismissal cue.
  await page.mouse.click(200, 400);
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("status")).toContainText("Unsaved changes");
  // Dirty: Escape still closes without confirmation.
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

  // Opened from Home: saving closes the drawer, stays on /, and shows the floating Saved notice
  // with an action to reopen the transaction's Correction in the drawer.
  await page.goto("/");
  const plus = page
    .getByRole("banner")
    .getByRole("link", { name: "New transaction" });
  await plus.click();
  const drawer = page.getByRole("dialog", { name: "New transaction" });
  await drawer.getByLabel("Amount").fill("31");
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
  const homeNotice = page.getByRole("status").filter({ hasText: "Saved." });
  await expect(homeNotice).toBeVisible();
  await expect(
    homeNotice.getByRole("link", { name: "View transaction" }),
  ).toBeVisible();
  // Notice aligns inside the desktop content column and dismisses via ✕.
  const [noticeBox, mainBox] = await Promise.all([
    homeNotice.boundingBox(),
    page.getByRole("main").boundingBox(),
  ]);
  if (!noticeBox || !mainBox) {
    throw new Error("Expected notice and main bounding boxes");
  }
  expect(noticeBox.x).toBeGreaterThanOrEqual(mainBox.x - 1);
  expect(noticeBox.x + noticeBox.width).toBeLessThanOrEqual(
    mainBox.x + mainBox.width + 1,
  );
  await homeNotice.getByRole("button", { name: "Dismiss notice" }).click();
  await expect(homeNotice).toHaveCount(0);

  // Opened from Reports: saving closes the drawer, stays on /reports, and shows floating Saved notice,
  // which retires when navigating to another route.
  await page.goto("/reports");
  await plus.click();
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
  // because the new row is off-filter. Clicking "View transaction" reopens its Correction in the drawer.
  await plus.click();
  await drawer.getByLabel("Amount").fill("19");
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  await expect(page).toHaveURL(/\/transactions\?type=income$/);
  const offFilterNotice = page
    .getByRole("status")
    .filter({ hasText: "Saved." });
  await expect(offFilterNotice).toBeVisible();
  // Notices with a reopen/view action stay visible past the 5.5s auto-dismiss window.
  await page.waitForTimeout(5800);
  await expect(offFilterNotice).toBeVisible();
  await offFilterNotice.getByRole("link", { name: "View transaction" }).click();
  const editDrawer = page.getByRole("dialog", { name: "Edit expense" });
  await expect(editDrawer).toBeVisible();
  await expect(editDrawer.getByLabel("Amount")).toHaveValue("19.00");
  await editDrawer.getByRole("button", { name: "Close" }).click();
  await expect(editDrawer).toHaveCount(0);
});

test("desktop Correction and Record refund drawers support in-drawer Back navigation, dirty discard, Delete, and Wallet rows", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "The desktop entry drawer is desktop-only");
  await signUpFreshUser(page);
  await createWalletThroughForm(page, {
    name: "Cash",
    openingAmount: "1000",
    openingDate: addDays(today, -3),
  });

  // Seed an 80.00 expense from /transactions.
  await page.goto("/transactions");
  await page
    .getByRole("banner")
    .getByRole("link", { name: "New transaction" })
    .click();
  const newDrawer = page.getByRole("dialog", { name: "New transaction" });
  await newDrawer.getByLabel("Amount").fill("80");
  await newDrawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(newDrawer).toHaveCount(0);

  // Open Wallet page and verify clicking a transaction row opens Correction in the drawer without changing URL.
  await page
    .getByRole("navigation", { name: "Primary" })
    .getByRole("link", { name: "Wallets" })
    .click();
  await page.getByRole("link", { name: /Cash/ }).click();
  await expect(page).toHaveURL(/\/wallets\/[0-9a-f-]+$/);
  const walletUrl = page.url();

  const rows = page.locator("[data-transaction-row]");
  await rows.filter({ hasText: "80.00" }).getByRole("link").first().click();
  await expect(page).toHaveURL(walletUrl);
  const editExpense = page.getByRole("dialog", { name: "Edit expense" });
  await expect(editExpense).toBeVisible();
  const initialBox = await editExpense.boundingBox();
  expect(initialBox?.width).toBeGreaterThanOrEqual(479);
  expect(initialBox?.width).toBeLessThanOrEqual(480.5);

  // Dirty discard + ‹ Back reload fresh: edit Amount to 99, switch to Record refund without modal,
  // then press ‹ Back and verify parent expense reloads fresh at 80.00.
  await editExpense.getByLabel("Amount").fill("99");
  await editExpense.getByRole("link", { name: "Record refund" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  const refundDrawer = page.getByRole("dialog", { name: "Record refund" });
  await expect(refundDrawer).toBeVisible();
  const refundBox = await refundDrawer.boundingBox();
  expect(refundBox?.width).toBe(initialBox?.width);
  await refundDrawer.getByRole("button", { name: "Back" }).click();
  await expect(editExpense).toBeVisible();
  await expect(editExpense.getByLabel("Amount")).toHaveValue("80.00");

  // Record a 20.00 refund from inside Correction: saving returns to parent Correction with updated Refunds list.
  await editExpense.getByRole("link", { name: "Record refund" }).click();
  await refundDrawer.getByLabel("Amount").fill("20");
  await refundDrawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(editExpense).toBeVisible();
  await expect(
    editExpense.getByRole("list", { name: "Linked refunds" }),
  ).toContainText("฿20.00");

  // Click linked refund row -> Edit refund with ‹ Back -> Save -> pops back to parent Correction with updated Refunds list.
  await editExpense
    .getByRole("list", { name: "Linked refunds" })
    .getByRole("link")
    .first()
    .click();
  const editRefund = page.getByRole("dialog", { name: "Edit refund" });
  await expect(editRefund).toBeVisible();
  await expect(editRefund.getByRole("button", { name: "Back" })).toBeVisible();
  await editRefund.getByLabel("Amount").fill("15");
  await editRefund.getByRole("button", { name: "Save", exact: true }).click();
  await expect(editExpense).toBeVisible();
  await expect(
    editExpense.getByRole("list", { name: "Linked refunds" }),
  ).toContainText("฿15.00");

  // Reopen linked refund row -> Delete refund -> returns to parent Correction with notice.
  await editExpense
    .getByRole("list", { name: "Linked refunds" })
    .getByRole("link")
    .first()
    .click();
  await expect(editRefund).toBeVisible();
  await editRefund.getByRole("button", { name: "Delete refund" }).click();
  const confirmRefund = page.getByRole("alertdialog", {
    name: "Delete this refund?",
  });
  await confirmRefund
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(confirmRefund).toHaveCount(0);
  await expect(editExpense).toBeVisible();
  await expect(editExpense.getByText("Transaction deleted.")).toBeVisible();
  await expect(editExpense.getByText("None recorded.")).toBeVisible();

  // Delete the root expense from inside Correction: closes drawer, refreshes table in place, shows notice.
  await editExpense.getByRole("button", { name: "Delete expense" }).click();
  const confirmExpense = page.getByRole("alertdialog", {
    name: "Delete this expense?",
  });
  await confirmExpense
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(confirmExpense).toHaveCount(0);
  await expect(editExpense).toHaveCount(0);
  const deletedNotice = page
    .getByRole("status")
    .filter({ hasText: "Transaction deleted." });
  await expect(deletedNotice).toBeVisible();
  await expect(rows.filter({ hasText: "80.00" })).toHaveCount(0);

  // Actionless notice pauses while hovered, then auto-dismisses once left alone.
  await deletedNotice.hover();
  await page.waitForTimeout(5800);
  await expect(deletedNotice).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(deletedNotice).toHaveCount(0, { timeout: 8000 });

  // Seed another expense and test row menu Refund -> Linked expense chip -> ‹ Back.
  await page
    .getByRole("banner")
    .getByRole("link", { name: "New transaction" })
    .click();
  await newDrawer.getByLabel("Amount").fill("50");
  await newDrawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(newDrawer).toHaveCount(0);

  await rows
    .filter({ hasText: "50.00" })
    .getByRole("button", { name: /^Actions for/ })
    .click();
  await page.getByRole("menuitem", { name: "Refund" }).click();
  await expect(refundDrawer).toBeVisible();
  await refundDrawer.getByRole("link", { name: /Refund of/ }).click();
  await expect(editExpense).toBeVisible();
  await expect(editExpense.getByRole("button", { name: "Back" })).toBeVisible();
  await editExpense.getByRole("button", { name: "Back" }).click();
  await expect(refundDrawer).toBeVisible();
});
