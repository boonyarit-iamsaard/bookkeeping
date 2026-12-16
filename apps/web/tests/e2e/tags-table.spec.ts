import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { z } from "zod";
import { createWalletThroughForm } from "./helpers/create-wallet";
import { signUpFreshUser } from "./helpers/sign-up-fresh-user";
import { isDesktop } from "./helpers/viewport";

test.setTimeout(120_000);

const idSchema = z.object({ id: z.string() });
const collectionSchema = z.object({
  items: z.array(z.object({ id: z.string(), name: z.string() })),
});

/**
 * Three tags: Newest on a 10 Sep expense refunded on 12 Sep, Older on a 1 Sep
 * expense, and Idle on nothing. Returns Newest's id.
 */
async function seedTags(page: Page, baseURL: string): Promise<string> {
  const apiOrigin = process.env.VITE_API_ORIGIN;
  if (!apiOrigin) {
    throw new Error("The browser test has no API origin");
  }
  const headers = { origin: baseURL };
  async function post(path: string, data: unknown) {
    const response = await page.request.post(`${apiOrigin}${path}`, {
      headers: { ...headers, "idempotency-key": randomUUID() },
      data,
    });
    expect(response.ok()).toBe(true);
    return idSchema.parse(await response.json()).id;
  }
  const [wallets, categories] = await Promise.all(
    ["/v1/wallets", "/v1/categories"].map(async (path) =>
      collectionSchema.parse(
        await (
          await page.request.get(`${apiOrigin}${path}`, { headers })
        ).json(),
      ),
    ),
  );
  const walletId = wallets?.items[0]?.id;
  const categoryId = categories?.items.find(
    (item) => item.name === "Groceries",
  )?.id;
  if (!walletId || !categoryId) {
    throw new Error("The seeded wallet or Groceries was not found");
  }
  const newest = await post("/v1/tags", { name: "Newest" });
  const older = await post("/v1/tags", { name: "Older" });
  await post("/v1/tags", { name: "Idle" });
  const expense = (transactionDate: string, tagId: string) =>
    post("/v1/transactions", {
      type: "expense",
      amount: { value: "100.00", currency: "THB" },
      walletId,
      categoryId,
      transactionDate,
      note: "",
      tagIds: [tagId],
    });
  const refunded = await expense("2026-09-10", newest);
  await expense("2026-09-01", older);
  await post("/v1/transactions", {
    type: "refund",
    amount: { value: "20.00", currency: "THB" },
    walletId,
    refundOfTransactionId: refunded,
    transactionDate: "2026-09-12",
    note: "",
  });
  return newest;
}

test.afterEach(async ({ page }) => {
  expect(
    (await page.pageErrors({ filter: "all" })).map((error) => error.stack),
  ).toEqual([]);
});

test("Tags is a capped table, newest Last used first, with a name search and count links to Transactions", {
  tag: "@matrix",
}, async ({ page, baseURL }) => {
  test.skip(!isDesktop(page), "Phone keeps its list");
  if (!baseURL) {
    throw new Error("The browser test has no client origin");
  }
  await signUpFreshUser(page);
  await createWalletThroughForm(page, {
    name: "Cash",
    openingAmount: "1000",
    openingDate: "2026-08-01",
  });
  const newestId = await seedTags(page, baseURL);
  await page.goto("/tags");

  const table = page.getByRole("table", { name: "Tags" });
  await expect(table.getByRole("columnheader")).toHaveText([
    "Name",
    "Last used",
    "Transactions",
    "Actions",
  ]);
  const names = table.locator("[data-tag-row]");
  const lastUsed = table.locator("tbody tr td:nth-child(2)");
  await expect(names).toHaveText(["Newest", "Older", "Idle"]);
  await expect(lastUsed).toHaveText(["12 Sep 2026", "1 Sep 2026", "—"]);
  await expect(page.getByText("3 tags", { exact: true })).toBeVisible();
  const lastUsedHeader = table.getByRole("columnheader", { name: "Last used" });
  await expect(lastUsedHeader).toHaveAttribute("aria-sort", "descending");

  // A tag with no date stays last whichever way Last used sorts.
  await lastUsedHeader.getByRole("button").click();
  await expect(lastUsedHeader).toHaveAttribute("aria-sort", "ascending");
  await expect(names).toHaveText(["Older", "Newest", "Idle"]);

  // One card, capped at 48rem and starting where the title starts.
  const cardBox = await table.evaluate((element) => {
    const { x, width } = element
      .closest(".shadow-card")
      ?.getBoundingClientRect() ?? { x: -1, width: Number.POSITIVE_INFINITY };
    return { x, width };
  });
  const titleBox = await page
    .getByRole("heading", { name: "Tags", level: 1 })
    .boundingBox();
  expect(cardBox.width).toBeLessThanOrEqual(768.5);
  expect(Math.abs(cardBox.x - (titleBox?.x ?? -9))).toBeLessThan(1);
  await expect(page.getByLabel("Rows per page")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Columns" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Filters/ })).toHaveCount(0);
  expect(
    await table
      .locator("thead")
      .evaluate((element) => getComputedStyle(element).position),
  ).toBe("sticky");

  // Search narrows by name and keeps the sort; nothing goes in the address.
  const search = page.getByRole("searchbox", { name: "Search tags" });
  await search.fill("e");
  await expect(names).toHaveText(["Older", "Newest", "Idle"]);
  await search.fill("ne");
  await expect(names).toHaveText(["Newest"]);
  await search.fill("zzz");
  await expect(
    page.getByRole("heading", { name: "No matching tags" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/tags$/);
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(search).toHaveValue("");
  await expect(names).toHaveText(["Older", "Newest", "Idle"]);

  // A count of 0 is plain text; a count links to that tag's transactions, refunds included.
  const idleRow = table.getByRole("row", { name: /Idle/ });
  await expect(idleRow.getByRole("link")).toHaveCount(0);
  await expect(idleRow.getByRole("cell").nth(2)).toHaveText("0");
  await table
    .getByRole("link", { name: "2 transactions tagged Newest" })
    .click();
  await expect(page).toHaveURL(
    new RegExp(`/transactions\\?tagId=[^&]*${newestId}[^&]*$`),
  );
  await expect(page.locator("[data-transaction-row]")).toHaveCount(2);
});

test("Edit tag opens in the right-hand drawer, renames, merges with the survivor highlighted, and deletes with a notice", {
  tag: "@matrix",
}, async ({ page, baseURL }) => {
  test.skip(!isDesktop(page), "Phone keeps its sheet");
  if (!baseURL) {
    throw new Error("The browser test has no client origin");
  }
  await signUpFreshUser(page);
  await createWalletThroughForm(page, {
    name: "Cash",
    openingAmount: "1000",
    openingDate: "2026-08-01",
  });
  await seedTags(page, baseURL);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/tags");

  const table = page.getByRole("table", { name: "Tags" });
  const names = table.locator("[data-tag-row]");
  const drawer = page.getByRole("dialog", { name: "Edit tag" });
  const nameField = drawer.getByLabel("Name", { exact: true });
  const save = drawer.getByRole("button", { name: /^(Save|Merge)/ });

  // The name opens the drawer: 30rem, flush right, headed by the tag and its count.
  const newestName = table.getByRole("button", { name: "Newest", exact: true });
  await newestName.click();
  await expect(drawer).toBeVisible();
  await expect(drawer).toContainText("Newest · 2 transactions");
  const box = await drawer.boundingBox();
  expect(box?.width).toBeCloseTo(480, 0);
  expect(Math.round((box?.x ?? 0) + (box?.width ?? 0))).toBe(
    await page.evaluate(() =>
      Math.round(document.body.getBoundingClientRect().right),
    ),
  );
  await expect(save).toBeDisabled();

  // A changed name ignores the dimmed page and shows the blocked-dismissal cue; Escape closes and returns focus.
  await nameField.fill("Newer");
  await page.mouse.click(200, 400);
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("status")).toContainText("Unsaved changes");
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await expect(newestName).toBeFocused();

  // ✕ and Cancel close it too.
  await newestName.click();
  await drawer.getByRole("button", { name: "Close" }).click();
  await expect(drawer).toHaveCount(0);
  await table.getByRole("button", { name: "Actions for Older" }).click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  await expect(drawer).toContainText("Older · 1 transaction");
  await drawer.getByRole("button", { name: "Cancel" }).click();
  await expect(drawer).toHaveCount(0);
  await expect(
    table.getByRole("button", { name: "Actions for Older" }),
  ).toBeFocused();

  // A refused rename keeps the drawer, the text, and the reason.
  const search = page.getByRole("searchbox", { name: "Search tags" });
  await search.fill("e");
  await table.getByRole("button", { name: "Older", exact: true }).click();
  await nameField.fill("   ");
  await nameField.press("Enter");
  await expect(drawer.getByText("Enter a name for the tag.")).toBeVisible();
  await expect(nameField).toHaveValue("   ");

  // Enter saves; the table keeps its search and highlights the renamed row.
  await nameField.fill("Oldest");
  await nameField.press("Enter");
  await expect(drawer).toHaveCount(0);
  await expect(page.getByText("Older is now Oldest.")).toBeVisible();
  await expect(search).toHaveValue("e");
  await expect(table.getByRole("row", { name: /Oldest/ })).toHaveAttribute(
    "data-saved",
    "true",
  );

  // Another tag's name warns before it merges; the survivor is highlighted.
  await table.getByRole("button", { name: "Oldest", exact: true }).click();
  await nameField.fill("Newest");
  await expect(drawer).toContainText("Newest already exists");
  await drawer.getByRole("button", { name: "Merge tags" }).click();
  await expect(drawer).toHaveCount(0);
  await expect(page.getByText("Oldest merged into Newest.")).toBeVisible();
  await expect(names).toHaveText(["Newest", "Idle"]);
  await expect(table.getByRole("row", { name: /Newest/ })).toHaveAttribute(
    "data-saved",
    "true",
  );

  // Delete says the transactions stay, then closes the drawer with its notice.
  await table.getByRole("button", { name: "Newest", exact: true }).click();
  await drawer.getByRole("button", { name: "Delete…" }).click();
  await expect(drawer).toContainText("They stay, otherwise unchanged.");
  await drawer.getByRole("button", { name: "Delete Newest" }).click();
  await expect(drawer).toHaveCount(0);
  const deletedNotice = page
    .getByRole("status")
    .filter({ hasText: "Newest deleted and taken off its 3 transactions." });
  await expect(deletedNotice).toBeVisible();
  await deletedNotice.getByRole("button", { name: "Dismiss notice" }).click();
  await expect(deletedNotice).toHaveCount(0);
  await expect(names).toHaveText(["Idle"]);

  // Opening New transaction from the top bar closes Edit tag instead of stacking.
  await table.getByRole("button", { name: "Idle", exact: true }).click();
  await expect(drawer).toBeVisible();
  await page
    .locator("a[href^='/transactions/new']")
    .evaluate((link: HTMLElement) => link.click());
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(
    page.getByRole("dialog", { name: "New transaction" }),
  ).toBeVisible();
});
