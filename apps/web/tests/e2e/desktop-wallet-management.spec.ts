import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { expectInOrder } from "./helpers/expect-in-order";
import { seedWallets } from "./helpers/seed-wallets";
import { signUpFreshUser } from "./helpers/sign-up-fresh-user";
import { isDesktop } from "./helpers/viewport";

// From 1024px `/wallets/:id/manage` is one 30rem card laid out like the
// transaction correction form: the Opening correction leads with a pinned
// Save, and Savings wallet, Archive and Delete sit below and act at once.

test.setTimeout(120_000);
const ROUND_TRIP = { timeout: 20_000 };

test.afterEach(async ({ page }) => {
  expect(
    (await page.pageErrors({ filter: "all" })).map((error) => error.stack),
  ).toEqual([]);
});

async function openManage(page: Page, name: string) {
  await page.goto("/wallets");
  await page.getByRole("link", { name, exact: true }).click();
  await expect(page).toHaveURL(/\/wallets\/[0-9a-f-]+$/);
  const walletUrl = page.url();
  await page.goto(`${walletUrl}/manage`);
  return walletUrl;
}

test("the desktop manage card leads with the Opening correction and acts below it", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "The desktop manage card is desktop-only");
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
      openingAmount: "1.00",
      openingDate: "2026-09-01",
    },
  ]);
  const walletUrl = await openManage(page, "Rainy day");

  const card = page.getByRole("form", { name: "Rainy day" });
  const box = await card.boundingBox();
  expect(box?.width).toBeCloseTo(480, 0);
  const balance = card.getByRole("region", { name: "Wallet balance" });
  const openingHeading = card.getByRole("heading", {
    name: "Correct opening balance",
  });
  const openingCaption = card.getByText(
    /recalculates closing balances while retaining internal change history/i,
  );
  await expect(openingCaption).toBeVisible();
  const amount = card.getByLabel("Opening balance", { exact: true });
  const date = card.getByLabel("Opening date");
  const savings = card.getByRole("heading", { name: "Savings wallet" });
  const archive = card.getByRole("heading", { name: "Archive wallet" });
  const remove = card.getByRole("button", { name: "Delete wallet…" });
  await expectInOrder([
    balance,
    openingHeading,
    amount,
    date,
    savings,
    archive,
    remove,
  ]);
  expect((await amount.boundingBox())?.height).toBeCloseTo(48, 0);
  await expect(
    page.getByRole("button", { name: "Save opening correction" }),
  ).toHaveCount(0);

  // Save waits for a change to the opening fields; footer reads Close while untouched
  // and switches to Cancel + shows live Current balance preview when edited.
  const save = card.getByRole("button", { name: "Save", exact: true });
  const preview = card.getByRole("region", { name: "Balance after saving" });
  await expect(save).toBeDisabled();
  await expect(card.getByRole("link", { name: "Close" })).toBeVisible();
  await expect(preview).toHaveCount(0);

  await amount.fill("500.25");
  await expect(save).toBeEnabled();
  await expect(card.getByRole("link", { name: "Cancel" })).toBeVisible();
  await expect(preview).toContainText("Current balance");
  await expect(preview).toContainText("฿500.00");
  await expect(preview).toContainText("฿500.25");

  // Negative balance preview uses true Unicode minus.
  await amount.fill("-100.00");
  await expect(preview).toContainText("−฿100.00");

  // Invalid input hides the preview while keeping Cancel and Save enabled.
  await amount.fill("abc");
  await expect(preview).toHaveCount(0);
  await expect(card.getByRole("link", { name: "Cancel" })).toBeVisible();

  // The same amount written differently is no change: reverts to Close and hides preview.
  await amount.fill("500");
  await expect(save).toBeDisabled();
  await expect(card.getByRole("link", { name: "Close" })).toBeVisible();
  await expect(preview).toHaveCount(0);
  await amount.fill("500.00");
  await expect(save).toBeDisabled();
  await expect(card.getByRole("link", { name: "Close" })).toBeVisible();

  // Savings wallet and Archive act at once and report in their own section; footer remains Close.
  await card.getByRole("button", { name: "Mark as a Savings wallet" }).click();
  await expect(card.getByRole("status")).toContainText(
    "Marked as a Savings wallet",
    ROUND_TRIP,
  );
  await expect(balance).toContainText("Savings");
  await card
    .getByRole("button", { name: "Archive wallet", exact: true })
    .click();
  await expect(
    card.getByRole("button", { name: "Unarchive wallet", exact: true }),
  ).toBeVisible(ROUND_TRIP);
  await expect(balance).toContainText("Archived");
  await expect(card.getByRole("link", { name: "Close" })).toBeVisible();
  await expect(page).toHaveURL(/\/manage$/);

  // Cancel returns to the wallet without saving.
  await amount.fill("999");
  await card.getByRole("link", { name: "Cancel" }).click();
  await expect(page).toHaveURL(walletUrl);
  await expect(page.getByText("Opening balance corrected.")).toHaveCount(0);

  // Save makes only the Opening correction, and the wallet page reports it.
  await page.goto(`${walletUrl}/manage`);
  await amount.fill("500.25");
  await save.click();
  await expect(page).toHaveURL(`${walletUrl}?corrected=1`, ROUND_TRIP);
  await expect(page.getByRole("status")).toContainText(
    "Opening balance corrected.",
  );

  // The corrected wallet keeps its change history, so Delete is refused.
  await page.goto(`${walletUrl}/manage`);
  await remove.click();
  await card.getByRole("button", { name: "Delete permanently" }).click();
  await expect(card.getByRole("alert")).toContainText(
    "retained transaction or change history",
    ROUND_TRIP,
  );
  await expect(page).toHaveURL(/\/manage$/);

  // A wallet with no history deletes and lands on Wallets.
  await openManage(page, "Typo");
  await page.getByRole("button", { name: "Delete wallet…" }).click();
  await page.getByRole("button", { name: "Delete permanently" }).click();
  await expect(page).toHaveURL(/\/wallets$/, ROUND_TRIP);
  await expect(
    page.getByRole("link", { name: "Typo", exact: true }),
  ).toHaveCount(0);
});
