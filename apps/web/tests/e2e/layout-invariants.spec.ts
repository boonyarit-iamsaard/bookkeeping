import type { Locator, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import {
  cashWalletId,
  firstTransactionId,
  signInAsDemoAccount,
} from "./helpers/demo-account";
import {
  expectNoClippedMoney,
  expectNoWrappedMoney,
} from "./helpers/expect-unclipped";
import { expectNoHorizontalOverflow, isDesktop } from "./helpers/viewport";

test.setTimeout(120_000);

test.afterEach(async ({ page }) => {
  expect(
    (await page.pageErrors({ filter: "all" })).map((error) => error.stack),
  ).toEqual([]);
});

async function boxOf(locator: Readonly<Locator>) {
  await expect(locator).toBeVisible();
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error("Expected a visible element with a bounding box");
  }
  return box;
}

function centerY(box: Readonly<{ y: number; height: number }>) {
  return box.y + box.height / 2;
}

async function expectVerticallyCentered(
  first: Readonly<Locator>,
  second: Readonly<Locator>,
) {
  expect(
    Math.abs(centerY(await boxOf(first)) - centerY(await boxOf(second))),
  ).toBeLessThanOrEqual(1.5);
}

async function gotoReadyRoute(page: Readonly<Page>, route: string) {
  await page.goto(route);
  await expect(page.locator("main:not([aria-busy])")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await expectNoHorizontalOverflow(page);
}

test("seeded sample ledger has no wrapped or clipped money and no horizontal overflow", {
  tag: "@matrix",
}, async ({ page }) => {
  await signInAsDemoAccount(page);
  const cashId = await cashWalletId(page);
  const txId = await firstTransactionId(page);

  const moneyRoutes = [
    "/",
    "/transactions",
    `/transactions/${txId}`,
    "/wallets",
    `/wallets/${cashId}`,
    `/wallets/${cashId}/manage`,
    "/reports",
  ];
  const otherRoutes = [
    "/categories",
    "/tags",
    "/transactions/new",
    "/wallets/new",
  ];
  const widths = isDesktop(page) ? [1024, 1280, 1440] : [360];
  const height = isDesktop(page) ? 800 : 780;

  for (const width of widths) {
    await page.setViewportSize({ width, height });
    for (const route of moneyRoutes) {
      await gotoReadyRoute(page, route);
      await expectNoWrappedMoney(page);
      await expectNoClippedMoney(page);
    }
    for (const route of otherRoutes) {
      await gotoReadyRoute(page, route);
    }
  }
});

test("desktop history fits 10 rows above the footer beneath the summary strip and places primary actions in the top bar", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "Desktop layout invariant only");
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsDemoAccount(page);

  // Desktop History: summary strip sits above the 10-row table and its footer.
  await page.goto("/transactions");
  const summary = page.getByRole("region", { name: "Income" });
  const table = page.getByRole("table", { name: "Transactions" });
  const rows = table.locator("[data-transaction-row]");
  await expect(rows).toHaveCount(10);

  const rowsPerPage = page.getByLabel("Rows per page");
  const lastPage = page.getByRole("button", { name: "Last page" });
  const summaryBox = await boxOf(summary);
  const tableBox = await boxOf(table);
  const lastRowBox = await boxOf(rows.last());
  const rowsPerPageBox = await boxOf(rowsPerPage);
  const lastPageBox = await boxOf(lastPage);
  expect(summaryBox.y + summaryBox.height).toBeLessThanOrEqual(
    tableBox.y + 0.5,
  );
  expect(lastRowBox.y + lastRowBox.height).toBeLessThanOrEqual(
    rowsPerPageBox.y + 0.5,
  );
  expect(lastPageBox.y + lastPageBox.height).toBeLessThanOrEqual(960);

  // #433: Transactions and Wallets place their per-screen Iris action in the top bar, not the title row.
  const main = page.locator("main:not([aria-busy])");
  const header = page.locator("header");
  await expect(
    header.getByRole("link", { name: "New transaction" }),
  ).toBeVisible();
  await expect(main.getByRole("link", { name: "New transaction" })).toHaveCount(
    0,
  );
  await expect(
    main.getByRole("heading", { level: 1, name: "Transactions" }),
  ).toBeVisible();

  await page.goto("/wallets");
  await expect(header.getByRole("link", { name: "New wallet" })).toBeVisible();
  await expect(
    header.getByRole("link", { name: "New transaction" }),
  ).toHaveCount(0);
  await expect(main.getByRole("link", { name: "New wallet" })).toHaveCount(0);
  await expect(
    main.getByRole("heading", { level: 1, name: "Wallets" }),
  ).toBeVisible();

  // Other desktop screens keep New transaction in the top bar and center their title-row actions.
  await page.goto("/categories");
  await expect(
    header.getByRole("link", { name: "New transaction" }),
  ).toBeVisible();
  await expectVerticallyCentered(
    main.getByRole("heading", { level: 1, name: "Categories" }),
    main.getByRole("button", { name: "New category" }),
  );
});
