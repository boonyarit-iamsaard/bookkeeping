import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { z } from "zod";
import { createWalletThroughForm } from "./helpers/create-wallet";
import { signInAsDemoAccount } from "./helpers/demo-account";
import { signUpFreshUser } from "./helpers/sign-up-fresh-user";
import { isDesktop } from "./helpers/viewport";

test.setTimeout(120_000);

const itemsSchema = z.object({
  items: z.array(
    z.object({ id: z.string(), name: z.string(), kind: z.string().optional() }),
  ),
});
const idSchema = z.object({ id: z.string() });

test.afterEach(async ({ page }) => {
  expect(
    (await page.pageErrors({ filter: "all" })).map((error) => error.stack),
  ).toEqual([]);
});

const TAG_NAMES = [
  "Anniversary dinner with the family",
  "Business travel reimbursable",
  "Christmas presents for everyone",
  "Dentist and other health costs",
  "Emergency household repairs",
];

/** The signed-in page's reads and creates against the test API. */
function apiClient(page: Page) {
  const apiOrigin = process.env.VITE_API_ORIGIN;
  const headers = { origin: new URL(page.url()).origin };
  const read = async (path: string) =>
    itemsSchema.parse(
      await (
        await page.request.get(`${apiOrigin}/v1/${path}`, { headers })
      ).json(),
    ).items;
  const post = async (path: string, data: object) => {
    const response = await page.request.post(`${apiOrigin}/v1/${path}`, {
      headers: { ...headers, "idempotency-key": randomUUID() },
      data,
    });
    expect(response.ok()).toBe(true);
    return idSchema.parse(await response.json()).id;
  };
  return { read, post };
}

/** Cash and Savings with an expense carrying five long tags, an income and a transfer. */
async function seedLedger(page: Page) {
  await signUpFreshUser(page);
  for (const name of ["Cash", "Savings"]) {
    await createWalletThroughForm(page, {
      name,
      openingAmount: "1000",
      openingDate: "2026-09-01",
    });
  }
  const { read, post } = apiClient(page);
  const wallets = await read("wallets");
  const cash = wallets.find((wallet) => wallet.name === "Cash")?.id;
  const savings = wallets.find((wallet) => wallet.name === "Savings")?.id;
  const categories = await read("categories");
  const uncategorized = (kind: string) =>
    categories.find(
      (item) => item.name === "Uncategorized" && item.kind === kind,
    )?.id;
  // A default child category, under Food & Drink.
  const restaurants = categories.find(
    (item) => item.name === "Restaurants",
  )?.id;
  if (!(cash && savings && restaurants)) {
    throw new Error("The seeded wallets or categories were not found");
  }
  const tagIds = [];
  for (const name of TAG_NAMES) {
    tagIds.push(await post("tags", { name }));
  }
  const amount = (value: string) => ({ value, currency: "THB" });
  await post("transactions", {
    type: "expense",
    amount: amount("80.00"),
    walletId: cash,
    categoryId: restaurants,
    transactionDate: "2026-09-10",
    note: "Five tags",
    tagIds,
  });
  await post("transactions", {
    type: "income",
    amount: amount("500.00"),
    walletId: cash,
    categoryId: uncategorized("income"),
    transactionDate: "2026-09-11",
    note: "",
    tagIds: [],
  });
  await post("transactions", {
    type: "transfer",
    amount: amount("100.00"),
    walletId: cash,
    destinationWalletId: savings,
    transactionDate: "2026-09-12",
    note: "",
  });
}

test("desktop history's type filter link, column menu and one-line tags cell", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "Phone keeps its month sections");
  await seedLedger(page);

  // No type tabs; a link with a type still narrows the table.
  await page.goto("/transactions?pageSize=10&type=expense");
  await expect(
    page.getByRole("navigation", { name: "Transaction type" }),
  ).toHaveCount(0);
  const table = page.getByRole("table", { name: "Transactions" });
  const rows = table.locator("[data-transaction-row]");
  await expect(rows).toHaveCount(1);
  await expect(page.getByRole("button", { name: /^Filters/ })).toHaveText(
    "Filters · 1",
  );
  await page.goto("/transactions?pageSize=10");
  await expect(rows).toHaveCount(3);

  // Tags have a button of their own, directly before Filters, each counting
  // only its own filters.
  await page.goto(
    "/transactions?pageSize=10&sort=amount&order=asc&type=expense",
  );
  const tags = page.getByRole("button", { name: /^Tags/ });
  const filters = page.getByRole("button", { name: /^Filters/ });
  await expect(tags).toHaveText("Tags");
  await expect(filters).toHaveText("Filters · 1");
  const [tagsBox, filtersBox] = await Promise.all([
    tags.boundingBox(),
    filters.boundingBox(),
  ]);
  if (!(tagsBox && filtersBox)) {
    throw new Error("The toolbar buttons have no box");
  }
  expect(Math.abs(tagsBox.y - filtersBox.y)).toBeLessThanOrEqual(1);
  expect(filtersBox.x - (tagsBox.x + tagsBox.width)).toBeLessThan(16);
  expect(filtersBox.x).toBeGreaterThan(tagsBox.x);

  // The list opens under the button with the search box focused, and its rows
  // show names only.
  await tags.click();
  const search = page.getByRole("combobox", { name: "Search tags" });
  const list = page.getByRole("listbox", { name: "Tags" });
  const options = list.getByRole("option");
  await expect(search).toBeFocused();
  await expect(options).toHaveCount(TAG_NAMES.length);
  await expect(
    page.getByText("Shows transactions with any chosen tag."),
  ).toBeVisible();
  const order = await options.allTextContents();
  expect([...order].sort()).toEqual(TAG_NAMES);

  // A picked tag filters at once, keeping sort and page size; the search
  // clears (and ignores case) while the list stays open and in place.
  await search.fill("DENTIST");
  await expect(options).toHaveCount(1);
  await search.press("Enter");
  await expect(page).toHaveURL(
    /\?pageSize=10&sort=amount&order=asc&type=expense&tagId=[^&]+$/,
  );
  await expect(search).toHaveValue("");
  await expect(options).toHaveText(order);
  await expect(tags).toHaveText("Tags · 1");
  await options.filter({ hasText: "Christmas" }).click();
  await expect(tags).toHaveText("Tags · 2");
  await expect(filters).toHaveText("Filters · 1");
  await expect(list.getByRole("option", { selected: true })).toHaveCount(2);
  await expect(options).toHaveText(order);

  // No match says so.
  await search.fill("zzz");
  await expect(options).toHaveCount(0);
  await expect(list).toContainText("No tag matches.");
  await search.fill("");

  // Escape returns focus to the button; reopening lists the chosen tags first.
  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);
  await expect(tags).toBeFocused();
  await tags.click();
  await expect(list.getByRole("option", { selected: true })).toHaveText([
    "Dentist and other health costs",
    "Christmas presents for everyone",
  ]);
  await expect(options.nth(0)).toContainText("Dentist");
  await expect(options.nth(1)).toContainText("Christmas");
  const reopened = await options.allTextContents();

  // Arrow keys move and Enter ticks; rows stay where they are while ticking.
  await search.press("ArrowDown");
  await search.press("ArrowDown");
  await search.press("Enter");
  await expect(tags).toHaveText("Tags · 3");
  await options.filter({ hasText: "Dentist" }).click();
  await expect(tags).toHaveText("Tags · 2");
  await expect(options).toHaveText(reopened);
  await page.keyboard.press("Escape");

  // Filters no longer holds tags, and counts only its own.
  await filters.click();
  const bar = page.getByRole("search", { name: "Filter transactions" });
  await expect(bar).toBeVisible();
  await expect(bar).not.toContainText("Tags");
  await expect(filters).toHaveText("Filters · 1");
  await page.keyboard.press("Escape");

  // A tag the app does not know still counts and has a chip to remove.
  const unknown = randomUUID();
  await page.goto(`/transactions?pageSize=10&tagId=${unknown}`);
  await expect(tags).toHaveText("Tags · 1");
  await expect(
    page.getByRole("list", { name: "Active filters" }).getByRole("listitem"),
  ).toHaveText([`Tag${unknown}`]);
  await page.goto("/transactions?pageSize=10");

  // Columns: Type is an icon after Date, its header read but not shown; Note
  // hidden by default; Date and Category always shown.
  const headers = table.locator("thead").getByRole("columnheader");
  await expect(headers).toHaveText([
    "Date",
    "Type",
    "Category",
    "Wallet",
    "Tags",
    "Amount",
    "Actions",
  ]);
  await expect(headers.nth(1).locator(".sr-only")).toHaveText("Type");
  const income = rows.filter({ hasText: "฿500.00" });
  const incomeIcon = income.getByRole("button", { name: "Income" });
  await incomeIcon.hover();
  await expect(page.locator("[data-slot=tooltip-content]")).toHaveText(
    "Income",
  );
  const iconRowHeight = (await income.boundingBox())?.height ?? 0;
  // No category or wallet title: the row link covers them, so none could show.
  await expect(
    table.locator('tbody a[href*="/transactions/"][title]'),
  ).toHaveCount(0);
  await expect(table.locator("tbody span[title]")).toHaveCount(0);
  await page.getByRole("button", { name: "Columns" }).click();
  const menu = page.getByRole("menu");
  await expect(
    menu.getByRole("menuitemcheckbox", { name: "Date" }),
  ).toBeDisabled();
  await expect(
    menu.getByRole("menuitemcheckbox", { name: "Category" }),
  ).toHaveAttribute("aria-checked", "true");
  await menu.getByRole("menuitemcheckbox", { name: "Type" }).click();
  await expect(headers.filter({ hasText: "Type" })).toHaveCount(0);
  // The icon's target overhangs its line rather than heightening the row.
  expect(
    Math.abs(((await income.boundingBox())?.height ?? 0) - iconRowHeight),
  ).toBeLessThanOrEqual(1);
  await menu.getByRole("menuitemcheckbox", { name: "Type" }).click();
  await menu.getByRole("menuitemcheckbox", { name: "Wallet" }).click();
  await menu.getByRole("menuitemcheckbox", { name: "Note" }).click();
  await page.keyboard.press("Escape");
  const chosen = [
    "Date",
    "Type",
    "Category",
    "Tags",
    "Note",
    "Amount",
    "Actions",
  ];
  await expect(headers).toHaveText(chosen);
  await page.reload();
  await expect(headers).toHaveText(chosen);
  // With Wallet hidden, a transfer's wallets move inline beside Transfer in Category.
  const transferRow = rows.filter({
    has: page.getByRole("link", { name: "Transfer · Cash → Savings" }),
  });
  await expect(transferRow).toBeVisible();
  const incomeRow = rows.filter({ hasText: "500.00" });
  const [transferBox, incomeBox] = await Promise.all([
    transferRow.boundingBox(),
    incomeRow.boundingBox(),
  ]);
  expect(
    Math.abs((transferBox?.height ?? 0) - (incomeBox?.height ?? 0)),
  ).toBeLessThanOrEqual(1);

  // Tags: one chip cut short, then +4 naming all five, on one line.
  const tagged = rows.filter({ hasText: "Five tags" });

  // A child category: the parent and "›" in Slate regular, the leaf Ink medium.
  const categoryLink = tagged.getByRole("link", {
    name: "Food & Drink › Restaurants",
  });
  const weightAndColor = (text: string) =>
    categoryLink.getByText(text, { exact: true }).evaluate((node) => {
      const style = getComputedStyle(node);
      return [style.fontWeight, style.color];
    });
  const [parentWeight, parentColor] = await weightAndColor("Food & Drink");
  const [leafWeight, leafColor] = await weightAndColor("Restaurants");
  expect([parentWeight, leafWeight]).toEqual(["400", "500"]);
  expect(parentColor).not.toBe(leafColor);
  const cell = tagged.getByRole("list", { name: "Tags" });
  await expect(cell.getByRole("link")).toHaveCount(1);
  await expect(cell.getByRole("link").first()).toHaveAttribute(
    "title",
    TAG_NAMES[0] ?? "",
  );
  const more = cell.getByRole("button", {
    name: `4 more tags: ${TAG_NAMES.join(", ")}`,
  });
  await expect(more).toHaveText("+4");
  const untagged = rows.filter({ hasText: "500.00" });
  const [taggedBox, untaggedBox] = await Promise.all([
    tagged.boundingBox(),
    untagged.boundingBox(),
  ]);
  // One line: as tall as an untagged row, give or take sub-pixel rounding.
  expect(
    Math.abs((taggedBox?.height ?? 0) - (untaggedBox?.height ?? 0)),
  ).toBeLessThanOrEqual(1);
  await cell.getByRole("link").focus();
  await page.keyboard.press("Tab");
  await expect(more).toBeFocused();
  await expect(page.locator("[data-slot=tooltip-content]")).toHaveText(
    TAG_NAMES.join(", "),
  );
  await expect(
    rows.filter({ hasText: "Transfer" }).getByRole("list", { name: "Tags" }),
  ).toHaveCount(0);

  // A chip filters the history by its tag, keeping the view.
  await cell.getByRole("link").click();
  await expect(page).toHaveURL(/pageSize=10&tagId=/);
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("Five tags");
});

test("desktop history's Tags list keeps its order when the tags refetch and every tag ticked in quick succession", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "Phone keeps its filter sheet");
  await seedLedger(page);
  await page.goto("/transactions?pageSize=10&sort=amount&order=asc");
  const tags = page.getByRole("button", { name: /^Tags/ });
  const list = page.getByRole("listbox", { name: "Tags" });
  const options = list.getByRole("option");
  await tags.click();
  await expect(options).toHaveCount(TAG_NAMES.length);

  // The order is fixed when the list opens: a refetch ranking the tags the
  // other way round (as new use would) leaves it alone.
  const opened = await options.allTextContents();
  let reverse = true;
  let reversed = 0;
  await page.route(/\/v1\/tags(\?|$)/, async (route) => {
    if (!reverse) {
      await route.continue();
      return;
    }
    const response = await route.fetch();
    const body = z
      .looseObject({ items: z.array(z.unknown()) })
      .parse(await response.json());
    reversed += 1;
    await route.fulfill({
      response,
      json: { ...body, items: body.items.toReversed() },
    });
  });
  // Returning to the tab refetches reads older than a second; keep returning
  // until the tags have been.
  await expect
    .poll(async () => {
      await page.evaluate(() => {
        window.dispatchEvent(new Event("visibilitychange"));
      });
      return reversed;
    })
    .toBeGreaterThan(0);
  await expect(options).toHaveText(opened);
  reverse = false;

  // Each tick's navigation settles only once the slow transactions read does.
  await page.route(/\/v1\/transactions\?/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await options.filter({ hasText: "Dentist" }).click();
  await options.filter({ hasText: "Christmas" }).click();
  await options.filter({ hasText: "Emergency" }).click();
  await expect(tags).toHaveText("Tags · 3");
  await expect(page).toHaveURL(
    /\?pageSize=10&sort=amount&order=asc&tagId=%5B(%22[^%]+%22(%2C)?){3}%5D$/,
  );
  await expect(list.getByRole("option", { selected: true })).toHaveCount(3);
});

test("desktop history's Tags list says when there are none, and stays under its button and scrolls inside", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "Phone keeps its filter sheet");
  await signUpFreshUser(page);
  await createWalletThroughForm(page, {
    name: "Cash",
    openingAmount: "1000",
    openingDate: "2026-09-01",
  });
  const { read, post } = apiClient(page);
  const cash = (await read("wallets"))[0]?.id;
  const category = (await read("categories")).find(
    (item) => item.name === "Uncategorized" && item.kind === "expense",
  )?.id;
  await post("transactions", {
    type: "expense",
    amount: { value: "80.00", currency: "THB" },
    walletId: cash,
    categoryId: category,
    transactionDate: "2026-09-10",
    note: "",
    tagIds: [],
  });
  await page.goto("/transactions");
  const tags = page.getByRole("button", { name: /^Tags/ });
  const list = page.getByRole("listbox", { name: "Tags" });
  await tags.click();
  await expect(list).toContainText(
    "No tags yet. Add them on income and expense entries.",
  );
  await page.keyboard.press("Escape");

  for (let number = 1; number <= 12; number += 1) {
    await post("tags", { name: `Errand ${number}` });
  }
  for (const size of [
    { width: 1024, height: 640 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(size);
    await page.goto("/transactions");
    await tags.click();
    await expect(list.getByRole("option")).toHaveCount(12);
    const popup = page.locator("[data-slot=popover-content]");
    const [button, box] = await Promise.all([
      tags.boundingBox(),
      popup.boundingBox(),
    ]);
    if (!(button && box)) {
      throw new Error("The Tags button or its list has no box");
    }
    // Under the button, 20rem wide, ending where it ends, inside the window.
    expect(box.y).toBeGreaterThanOrEqual(button.y + button.height);
    expect(Math.abs(box.width - 320)).toBeLessThanOrEqual(1);
    expect(
      Math.abs(box.x + box.width - (button.x + button.width)),
    ).toBeLessThanOrEqual(1);
    expect(box.y + box.height).toBeLessThanOrEqual(size.height);
    expect(box.height).toBeLessThanOrEqual(26 * 16 + 1);
    // The rows scroll inside the list, not the list past the window.
    expect(
      await list.evaluate(
        (element) => element.scrollHeight > element.clientHeight,
      ),
    ).toBe(true);
    await page.keyboard.press("Escape");
  }
});

test("desktop history keeps consistent column widths across pages and scrolls horizontally at 1024px when Note is shown", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "Phone keeps its month sections");
  await signInAsDemoAccount(page);
  await page.goto("/transactions?pageSize=10");

  const table = page.getByRole("table", { name: "Transactions" });
  const headers = table.locator("thead").getByRole("columnheader");
  await expect(headers).toHaveCount(7);

  const measureHeaderWidths = () =>
    headers.evaluateAll((elements) =>
      elements.map((element) => element.getBoundingClientRect().width),
    );

  const page1Widths = await measureHeaderWidths();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByText(/Page 2 of /)).toBeVisible();
  const page2Widths = await measureHeaderWidths();

  expect(page2Widths).toHaveLength(page1Widths.length);
  for (const [index, width] of page1Widths.entries()) {
    expect(Math.abs(width - (page2Widths[index] ?? 0))).toBeLessThanOrEqual(1);
  }

  // At 1024px with optional Note shown, the table container scrolls horizontally without overflowing the page.
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.getByRole("button", { name: "Columns" }).click();
  await page
    .getByRole("menu")
    .getByRole("menuitemcheckbox", { name: "Note" })
    .click();
  await page.keyboard.press("Escape");
  await expect(headers).toHaveCount(8);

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
