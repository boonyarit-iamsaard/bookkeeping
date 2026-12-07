import { APP_TIME_ZONE, addDays, todayIn } from "@bookkeeping/domain/dates";
import type { Locator } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { createWalletThroughForm } from "./helpers/create-wallet";
import { expectSavedRecord } from "./helpers/expect-saved-record";
import { signUpFreshUser } from "./helpers/sign-up-fresh-user";
import { isDesktop } from "./helpers/viewport";

// From 1024px transaction entry forms are pages on their own address, reached
// by links and returning the way phone does (ADR 0019). New wallet alone
// stays a dialog over its screen.

test.setTimeout(120_000);

test.afterEach(async ({ page }) => {
  expect(
    (await page.pageErrors({ filter: "all" })).map((error) => error.stack),
  ).toEqual([]);
});

/** A Ctrl or ⌘ click on `link` opens `path` in a new tab and leaves this one. */
async function expectOpensInNewTab(link: Locator, path: RegExp): Promise<void> {
  const page = link.page();
  const before = page.url();
  const [tab] = await Promise.all([
    page.context().waitForEvent("page"),
    link.click({ modifiers: ["ControlOrMeta"] }),
  ]);
  await expect(tab).toHaveURL(path);
  await tab.close();
  expect(page.url()).toBe(before);
}

test("from 1024px New transaction is a page that returns to where it opened", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "The desktop entry page is desktop-only");
  await signUpFreshUser(page);
  await createWalletThroughForm(page, {
    name: "Cash",
    openingAmount: "1000",
    openingDate: addDays(todayIn({ timeZone: APP_TIME_ZONE }), -3),
  });

  // The empty history's call to action is a link to the page, and Save
  // returns to history.
  const main = page.locator("main");
  await page.goto("/transactions");
  await main.getByRole("link", { name: "Record a transaction" }).click();
  await expect(page).toHaveURL(/\/transactions\/new\?/);
  expect(new URL(page.url()).searchParams.get("origin")).toBe("/transactions");
  await expect(
    page.getByRole("heading", { name: "New transaction", level: 1 }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await main.getByLabel("Amount").fill("7");
  await main.getByRole("button", { name: "Save", exact: true }).click();
  await expect(await expectSavedRecord(page)).toContainText("−฿7.00");
  expect(new URL(page.url()).pathname).toBe("/transactions");

  // Opened by its address, New transaction also saves to history.
  await page.goto("/transactions/new");
  await main.getByLabel("Amount").fill("8");
  await main.getByRole("button", { name: "Save", exact: true }).click();
  await expect(await expectSavedRecord(page)).toContainText("−฿8.00");
  expect(new URL(page.url()).pathname).toBe("/transactions");

  // The top bar's New transaction carries the screen it opened from.
  await page.goto("/transactions?type=expense");
  // On Transactions New transaction sits in the top bar, not on the title row.
  await expect(
    page.locator("main").getByRole("link", { name: "New transaction" }),
  ).toHaveCount(0);
  const plus = page
    .getByRole("banner")
    .getByRole("link", { name: "New transaction" });
  await expectOpensInNewTab(plus, /\/transactions\/new\?origin=/);
  await plus.click();
  await expect(page).toHaveURL(/\/transactions\/new\?/);
  expect(new URL(page.url()).searchParams.get("origin")).toBe(
    "/transactions?type=expense",
  );
  await expect(
    page.getByRole("heading", { name: "New transaction", level: 1 }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Reloading keeps the form; Escape does nothing.
  await page.reload();
  await main.getByLabel("Amount").fill("14");
  const entryUrl = page.url();
  await page.keyboard.press("Escape");
  expect(page.url()).toBe(entryUrl);
  await expect(main.getByLabel("Amount")).toHaveValue(/14/);

  // Escape in a nested picker closes only the picker.
  await main.getByRole("button", { name: /^Category/ }).click();
  const picker = page.getByRole("listbox", { name: "Category" });
  await expect(picker).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(picker).toHaveCount(0);
  await expect(main.getByRole("button", { name: /^Category/ })).toBeFocused();
  expect(page.url()).toBe(entryUrl);

  // The page is New transaction already, so the top bar drops its link.
  await expect(plus).toHaveCount(0);

  // Save returns to the origin with the new row highlighted.
  await main.getByLabel("Amount").fill("14");
  await main.getByRole("button", { name: "Save", exact: true }).click();
  const saved = await expectSavedRecord(page);
  await expect(saved).toContainText("−฿14.00");
  expect(new URL(page.url()).searchParams.get("type")).toBe("expense");

  // Cancel returns to the origin without saving.
  await plus.click();
  await main.getByLabel("Amount").fill("99");
  await main.getByRole("link", { name: "Cancel" }).click();
  await expect(page).toHaveURL(/\/transactions\?type=expense$/);
  await expect(page.getByText("−฿99.00")).toHaveCount(0);

  // A History load error has no title row, so the top bar keeps it.
  await page.route("**/v1/transactions?*", (route) =>
    route.fulfill({ status: 500 }),
  );
  await page.goto("/transactions");
  await expect(page.getByText("Your records could not load")).toBeVisible({
    timeout: 20_000,
  });
  await expect(plus).toBeVisible();
});

test("from 1024px a transaction opens on its Correction page, which returns to history without an origin, and New wallet stays a dialog", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "The desktop entry page is desktop-only");
  await signUpFreshUser(page);
  await createWalletThroughForm(page, {
    name: "Cash",
    openingAmount: "1000",
    openingDate: addDays(todayIn({ timeZone: APP_TIME_ZONE }), -3),
  });
  await page.goto("/transactions/new");
  await page.getByLabel("Amount").fill("500");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expectSavedRecord(page);
  const rows = page.locator("[data-transaction-row]");
  const href = await rows.getByRole("link").first().getAttribute("href");
  const id = /\/transactions\/([0-9a-f-]+)\/edit/.exec(href ?? "")?.[1];
  expect(id).toBeDefined();
  const detailUrl = `/transactions/${id}`;
  const correctionUrl = new RegExp(`${detailUrl}/edit$`);
  const main = page.locator("main");

  // A transaction's own address opens its Correction, and Back skips it.
  await page.goto(detailUrl);
  await expect(page).toHaveURL(correctionUrl);
  await expect(
    page.getByRole("heading", { name: "Edit expense", level: 1 }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(/\/transactions\?created=/);

  // An expense's Correction shows its refunds, with Record refund once.
  await page.goto(`${detailUrl}/edit`);
  await expect(main.getByText("None recorded")).toBeVisible();
  const recordRefund = main.getByRole("link", { name: "Record refund" });
  await expect(recordRefund).toHaveCount(1);

  // Escape does nothing; Cancel and the back link return to history.
  await main.getByLabel("Amount").fill("450");
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(correctionUrl);
  await main.getByRole("link", { name: "Cancel" }).click();
  await expect(page).toHaveURL(/\/transactions$/);
  await page.goto(`${detailUrl}/edit`);
  await page.getByRole("link", { name: "Back to transactions" }).click();
  await expect(page).toHaveURL(/\/transactions$/);

  // Save returns to history page 1 with the row lit.
  await page.goto(`${detailUrl}/edit`);
  await main.getByLabel("Amount").fill("450");
  await main.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/transactions\\?created=${id}$`));
  await expect(rows.filter({ hasText: "450.00" })).toHaveAttribute(
    "data-saved",
    "true",
  );

  // Record refund is a link to the Refund page, which Save returns from to history.
  await page.goto(`${detailUrl}/edit`);
  await expectOpensInNewTab(recordRefund, /\/refund$/);
  await recordRefund.click();
  await expect(page).toHaveURL(new RegExp(`${detailUrl}/refund$`));
  await expect(
    page.getByRole("heading", { name: "Record refund", level: 1 }),
  ).toBeVisible();
  await main.getByLabel("Amount").fill("50");
  await main.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/\/transactions\?created=[0-9a-f-]+$/);
  await expect(page.locator("[data-saved]")).toContainText("50.00");

  // A refunds-card row opens the refund's Correction, whose chip opens the expense's.
  await page.goto(`${detailUrl}/edit`);
  await main
    .getByRole("list", { name: "Linked refunds" })
    .getByRole("link")
    .click();
  await expect(
    page.getByRole("heading", { name: "Edit refund", level: 1 }),
  ).toBeVisible();
  await main.getByRole("link", { name: /^Refund of / }).click();
  await expect(page).toHaveURL(correctionUrl);
  await expect(
    page.getByRole("heading", { name: "Edit expense", level: 1 }),
  ).toBeVisible();

  // Direct links load with the form skeleton and then show the form as a page.
  const detailRead = /\/v1\/transactions\/[0-9a-f-]+$/;
  await page.route(detailRead, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2_500));
    await route.continue();
  });
  for (const [path, title] of [
    ["", "Edit expense"],
    ["/edit", "Edit expense"],
    ["/refund", "Record refund"],
  ]) {
    await page.goto(`${detailUrl}${path}`);
    await expect(page.getByRole("main", { name: "Loading" })).toContainText(
      "Loading entry form…",
    );
    await expect(
      page.getByRole("heading", { name: title, level: 1 }),
    ).toBeVisible();
    await expect(main.getByLabel("Amount")).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  await page.unroute(detailRead);

  // New wallet opens from the top bar and stays on Wallets, which lists it after Save.
  await page.goto("/wallets");
  await expect(
    page.locator("main").getByRole("link", { name: "New wallet" }),
  ).toHaveCount(0);
  await page
    .getByRole("banner")
    .getByRole("link", { name: "New wallet" })
    .click();
  const wallet = page.getByRole("dialog", { name: "New wallet" });
  await wallet.getByLabel("Name").fill("Bank");
  await wallet.getByLabel("Opening balance").fill("200");
  await wallet.getByRole("button", { name: "Create wallet" }).click();
  await expect(wallet).toHaveCount(0);
  await expect(page.getByText("Wallet created.")).toBeVisible();
  await expect(page).toHaveURL(/\/wallets$/);
  await expect(
    page.locator("[data-wallet-row]").filter({ hasText: "Bank" }),
  ).toBeVisible();

  await page.goto("/wallets/new");
  await expect(
    page.getByRole("heading", { name: "New wallet", level: 1 }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
