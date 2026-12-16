import { APP_TIME_ZONE, addDays, todayIn } from "@bookkeeping/domain/dates";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { chooseOption } from "./helpers/choose-option";
import { createWalletThroughForm } from "./helpers/create-wallet";
import { expectSavedRecord } from "./helpers/expect-saved-record";
import { signUpFreshUser } from "./helpers/sign-up-fresh-user";
import { isDesktop } from "./helpers/viewport";

// From 1024px the transaction entry form is a single-column 30rem (480px)
// card with a compact Balance after saving strip pinned above Cancel and Save.

test.setTimeout(120_000);

test.afterEach(async ({ page }) => {
  expect(
    (await page.pageErrors({ filter: "all" })).map((error) => error.stack),
  ).toEqual([]);
});

const today = todayIn({ timeZone: APP_TIME_ZONE });

/** A fresh Account with Cash at ฿1,000.00 and Bank at ฿200.00. */
async function signUpWithTwoWallets(page: Page): Promise<void> {
  await signUpFreshUser(page);
  for (const [name, openingAmount] of [
    ["Cash", "1000"],
    ["Bank", "200"],
  ] as const) {
    await createWalletThroughForm(page, {
      name,
      openingAmount,
      openingDate: addDays(today, -3),
    });
  }
}

/** The labels a reader sees: a screen-reader-only label has no width. */
async function visibleTexts(locator: Locator): Promise<number> {
  let seen = 0;
  for (const element of await locator.all()) {
    const box = await element.boundingBox();
    if (box && box.width > 2 && box.height > 2) {
      seen += 1;
    }
  }
  return seen;
}

test("the desktop entry page centers a single-column 30rem form with a compact balance strip", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "The desktop entry form is desktop-only");
  await signUpWithTwoWallets(page);

  await page.route(
    /\/v1\/wallets$/,
    async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 2_500));
      await route.continue();
    },
    { times: 1 },
  );
  await page.goto("/transactions/new");
  await expect(page.getByRole("main", { name: "Loading" })).toContainText(
    "Loading entry form…",
  );
  const main = page.locator("main");
  await expect(main.getByLabel("Amount")).toBeFocused();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Single-column 30rem (480px) card centered on the page, with no h2 section headings.
  const form = main.locator("form");
  await expect(form.getByRole("heading", { level: 2 })).toHaveCount(0);
  const strip = main.getByRole("region", { name: "Balance after saving" });
  for (const width of [1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const [mainBox, formBox] = await Promise.all([
      main.boundingBox(),
      form.boundingBox(),
    ]);
    expect(formBox?.width).toBeLessThanOrEqual(480.5);
    expect(formBox?.width).toBeGreaterThanOrEqual(470);
    if (mainBox && formBox) {
      const leftGap = formBox.x - mainBox.x;
      const rightGap = mainBox.x + mainBox.width - (formBox.x + formBox.width);
      expect(Math.abs(leftGap - rightGap)).toBeLessThanOrEqual(2);
    }
  }

  // Desktop control proportions: 48px Amount, 40px Note/Wallet/Category/Date/Type, 28px chips.
  const [amountBox, noteBox, walletBox, categoryBox, dateBox, todayChipBox] =
    await Promise.all([
      main.getByLabel("Amount").boundingBox(),
      main.getByLabel(/^Note/).boundingBox(),
      main.getByLabel("Wallet", { exact: true }).boundingBox(),
      main.getByRole("button", { name: /^Category/ }).boundingBox(),
      main.getByLabel("Date", { exact: true }).boundingBox(),
      main.getByRole("button", { name: "Today" }).boundingBox(),
    ]);
  expect(Math.round(amountBox?.height ?? 0)).toBe(48);
  expect(Math.round(noteBox?.height ?? 0)).toBe(40);
  expect(Math.round(walletBox?.height ?? 0)).toBe(40);
  expect(Math.round(categoryBox?.height ?? 0)).toBe(40);
  expect(Math.round(dateBox?.height ?? 0)).toBe(40);
  expect(Math.round(todayChipBox?.height ?? 0)).toBe(28);

  // One Type label, the field's own.
  expect(await visibleTexts(form.getByText("Type", { exact: true }))).toBe(1);

  // The balance strip shows "—" while the amount is empty, then updates live.
  await expect(strip).toContainText("Cash฿1,000.00 → —");
  await main.getByLabel("Amount").fill("33");
  await expect(strip).toContainText("Cash฿1,000.00 → ฿967.00");

  // Save, plain, is the one Save; it and Cancel stay in view as the page scrolls.
  await expect(main.getByRole("button", { name: /^Save/ })).toHaveText("Save");
  await expect(page.getByRole("link", { name: "Cancel" })).toHaveCount(1);
  await page.setViewportSize({ width: 1280, height: 480 });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(strip.getByRole("button", { name: "Save" })).toBeInViewport();
  await expect(strip.getByRole("link", { name: "Cancel" })).toBeInViewport();
  await page.setViewportSize({ width: 1280, height: 900 });

  // A transfer keeps From, Swap, and To without Category, and previews both wallets;
  // Enter on closed From saves.
  await main.getByRole("radio", { name: "Transfer" }).click();
  await expect(form.getByRole("heading", { level: 2 })).toHaveCount(0);
  await expect(
    form.getByRole("button", { name: "Swap wallets" }),
  ).toBeEnabled();
  await chooseOption(main.getByLabel("To", { exact: true }), "Bank");
  await expect(strip).toContainText("From · Cash฿1,000.00 → ฿967.00");
  await expect(strip).toContainText("To · Bank฿200.00 → ฿233.00");
  await main.getByLabel("From", { exact: true }).focus();
  await page.keyboard.press("Enter");
  const saved = await expectSavedRecord(page);
  await expect(saved).toContainText("Cash → Bank");
});

test("the desktop balance strip shows Unchanged on a Correction and Refund allowance on a Refund", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "The desktop entry form is desktop-only");
  await signUpWithTwoWallets(page);
  await page.goto("/transactions/new");
  const main = page.locator("main");
  await main.getByLabel("Amount").fill("500");
  await chooseOption(main.getByLabel("Wallet", { exact: true }), "Cash");
  await main.getByRole("button", { name: "Save" }).click();
  await expectSavedRecord(page);
  const editHref = await page
    .locator("[data-transaction-row]")
    .getByRole("link")
    .first()
    .getAttribute("href");
  if (!editHref) {
    throw new Error("Missing transaction edit link");
  }
  await page.goto(editHref);
  await expect(page.getByText("None recorded")).toBeVisible();
  const detailUrl = page.url().replace(/\/edit(?:\?.*)?$/, "");

  // A Correction disables Save until a field changes and reverses its saved movement first.
  const strip = main.getByRole("region", {
    name: "Balance after saving",
  });
  await expect(strip).toContainText("Cash฿500.00Unchanged");
  await expect(strip.getByRole("button", { name: "Save" })).toBeDisabled();
  // A fixed type shows one Type label in the compact top strip.
  expect(
    await visibleTexts(main.locator("form").getByText("Type", { exact: true })),
  ).toBe(1);
  await main.getByLabel("Amount").fill("450");
  await expect(strip.getByRole("button", { name: "Save" })).toBeEnabled();
  await expect(strip).toContainText("Cash฿500.00 → ฿550.00");
  // Moved to another wallet, both show; a balance below zero keeps its minus.
  await chooseOption(main.getByLabel("Wallet", { exact: true }), "Bank");
  await expect(strip).toContainText("Cash฿500.00 → ฿1,000.00");
  await expect(strip).toContainText("Bank฿200.00 → −฿250.00");
  await main.getByRole("link", { name: "Cancel" }).click();
  await expect(page).toHaveURL(/\/transactions$/);

  // A Refund shows the receiving wallet and the Refund allowance now → after.
  await page.goto(`${detailUrl}/refund`);
  await expect(strip).toContainText("Cash฿500.00 → ฿1,000.00");
  // The amount starts at the whole allowance.
  await expect(strip).toContainText("Refund allowance฿500.00 → ฿0.00");
  await main.getByLabel("Amount").fill("50");
  await expect(strip).toContainText("Refund allowance฿500.00 → ฿450.00");
  await expect(strip).toContainText("Cash฿500.00 → ฿550.00");
  await strip.getByRole("button", { name: "Save" }).click();
  await expect(page).toHaveURL(/\/transactions\?created=[0-9a-f-]+$/);

  // A failed load shows Try again where the form card goes.
  await page.route(/\/v1\/wallets$/, (route) => route.fulfill({ status: 500 }));
  await page.goto("/transactions/new");
  await expect(
    page.getByRole("heading", { name: "This entry could not load" }),
  ).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
});

test("the desktop pickers open lists that work from the keyboard", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "The desktop pickers are desktop-only");
  await signUpWithTwoWallets(page);
  await page.goto("/transactions/new");
  const main = page.locator("main");

  // Category: the button announces a dialog; ↑/↓ move, Enter picks and
  // returns focus to the field.
  const category = main.getByRole("button", { name: /^Category/ });
  await expect(category).toHaveAttribute("aria-haspopup", "dialog");
  await category.click();
  await page.getByRole("combobox", { name: "Search categories" }).fill("groc");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await expect(category).toHaveText("Food & Drink › Groceries");
  await expect(category).toBeFocused();

  // "New category…" opens the create dialog, which picks what it saves.
  await category.click();
  await page.getByRole("option", { name: "New category…" }).click();
  const create = page.getByRole("dialog", { name: "New expense category" });
  await create.getByLabel("Name", { exact: true }).fill("Coffee shops");
  await create.getByRole("button", { name: "Save category" }).click();
  await expect(create).toBeHidden();
  await expect(category).toHaveText("Coffee shops");

  // Tags: created inline, the list stays open, and the footer counts to the limit.
  const tags = main.getByRole("button", { name: /^Tags/ });
  await expect(tags).toHaveAttribute("aria-haspopup", "dialog");
  await tags.click();
  const search = page.getByRole("combobox", { name: "Search tags" });
  const list = page.getByRole("listbox", { name: /^Tags/ });
  for (const [index, name] of [
    "trip",
    "food",
    "work",
    "gift",
    "home",
  ].entries()) {
    await search.fill(name);
    await page.keyboard.press("Enter");
    await expect(list.getByRole("option", { name })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    if (index === 0) {
      await expect(list.locator("..")).toContainText("1 of 5 chosen");
    }
  }
  await expect(list.locator("..")).toContainText(
    "5 of 5 chosen. Remove one to add another.",
  );
  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);
  await expect(tags).toBeFocused();
  await expect(tags).toContainText("trip");

  // Pressing Enter on closed Category or Tags opens the picker instead of submitting.
  await category.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("combobox", { name: "Search categories" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/transactions\/new$/);
  await page.keyboard.press("Escape");
  await expect(category).toBeFocused();

  await tags.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("combobox", { name: "Search tags" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/transactions\/new$/);
  await page.keyboard.press("Escape");
  await expect(tags).toBeFocused();

  // Ctrl+Enter (or ⌘+Enter) submits the form from anywhere inside it,
  // including a closed picker trigger.
  await main.getByLabel("Amount").fill("12");
  await category.focus();
  await page.keyboard.press("ControlOrMeta+Enter");
  await expectSavedRecord(page);

  // Native Enter inside text/amount inputs still submits the form.
  await page.goto("/transactions/new");
  await main.getByLabel("Amount").fill("15");
  await main.getByLabel("Amount").press("Enter");
  await expectSavedRecord(page);
});
