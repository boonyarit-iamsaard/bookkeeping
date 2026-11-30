import { expect, test } from "@playwright/test";
import { chooseOption } from "./helpers/choose-option";
import { seedWallets } from "./helpers/seed-wallets";
import { signUpFreshUser } from "./helpers/sign-up-fresh-user";
import { isDesktop } from "./helpers/viewport";

test.afterEach(async ({ page }) => {
  expect(
    (await page.pageErrors({ filter: "all" })).map((error) => error.stack),
  ).toEqual([]);
});

test("Wallets paginates client-side with 10 rows per page default and resets to page 1 on sort or filter", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "Phone keeps its card list");
  await signUpFreshUser(page);
  await seedWallets(
    page,
    Array.from({ length: 12 }, (_, index) => {
      const number = String(index + 1).padStart(2, "0");
      return {
        name: `Wallet ${number}`,
        type: index % 2 === 0 ? ("cash" as const) : ("bank_account" as const),
        openingAmount: "100.00",
        openingDate: "2026-09-01",
      };
    }),
  );

  await page.goto("/wallets");
  const table = page.getByRole("table", { name: "Wallets" });
  const headers = table.locator("thead").getByRole("columnheader");
  const rows = table.locator("[data-wallet-row]");
  const firstPage = page.getByRole("button", { name: "First page" });
  const prevPage = page.getByRole("button", { name: "Previous page" });
  const nextPage = page.getByRole("button", { name: "Next page" });
  const lastPage = page.getByRole("button", { name: "Last page" });

  await expect(rows).toHaveCount(10);
  await expect(page.getByText("1–10 of 12 wallets")).toBeVisible();
  await expect(page.getByText("Page 1 of 2")).toBeVisible();
  await expect(firstPage).toBeDisabled();
  await expect(prevPage).toBeDisabled();
  await expect(nextPage).toBeEnabled();
  await expect(lastPage).toBeEnabled();

  const measureHeaderWidths = () =>
    headers.evaluateAll((elements) =>
      elements.map((element) => element.getBoundingClientRect().width),
    );
  const page1Widths = await measureHeaderWidths();

  await nextPage.click();
  await expect(rows).toHaveCount(2);
  await expect(page.getByText("11–12 of 12 wallets")).toBeVisible();
  await expect(page.getByText("Page 2 of 2")).toBeVisible();
  await expect(firstPage).toBeEnabled();
  await expect(prevPage).toBeEnabled();
  await expect(nextPage).toBeDisabled();
  await expect(lastPage).toBeDisabled();

  const page2Widths = await measureHeaderWidths();
  expect(page2Widths).toHaveLength(page1Widths.length);
  for (const [index, width] of page1Widths.entries()) {
    expect(Math.abs(width - (page2Widths[index] ?? 0))).toBeLessThanOrEqual(1);
  }

  await prevPage.click();
  await expect(rows).toHaveCount(10);
  await expect(page.getByText("Page 1 of 2")).toBeVisible();

  await lastPage.click();
  await expect(page.getByText("Page 2 of 2")).toBeVisible();

  // Sorting resets pagination to page 1.
  await table.getByRole("button", { name: "Wallet", exact: true }).click();
  await expect(page.getByText("Page 1 of 2")).toBeVisible();
  await expect(rows).toHaveCount(10);

  // Filtering resets pagination to page 1.
  await nextPage.click();
  await expect(page.getByText("Page 2 of 2")).toBeVisible();
  await page.getByRole("button", { name: /^Filters/ }).click();
  await chooseOption(
    page.getByRole("search", { name: "Filter wallets" }).getByLabel("Type"),
    "Cash",
  );
  await page.keyboard.press("Escape");
  await expect(rows).toHaveCount(6);
  await expect(page.getByText("6 of 12 wallets")).toBeVisible();
  await expect(page.getByText("Page 1 of 1")).toBeVisible();

  // Remove the filter and switch Rows per page to 25 (with 10, 25, 50 available).
  await page.getByRole("button", { name: "Remove type filter: Cash" }).click();
  await expect(rows).toHaveCount(10);
  await chooseOption(page.getByLabel("Rows per page"), "25");
  await expect(rows).toHaveCount(12);
  await expect(page.getByText("12 wallets").last()).toBeVisible();
  await expect(page.getByText("Page 1 of 1")).toBeVisible();

  // At 1024px with Opening balance shown, the table container scrolls horizontally without overflowing the page.
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.getByRole("button", { name: "Columns" }).click();
  await page
    .getByRole("menu")
    .getByRole("menuitemcheckbox", { name: "Opening balance" })
    .click();
  await page.keyboard.press("Escape");

  const container = page.locator('[data-slot="table-container"]');
  await expect
    .poll(() =>
      container.evaluate(
        (element) => element.scrollWidth > element.clientWidth,
      ),
    )
    .toBe(true);
  const pageOverflows = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(pageOverflows).toBe(false);
});
