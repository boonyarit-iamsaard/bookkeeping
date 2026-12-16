import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { z } from "zod";
import { chooseOption } from "./helpers/choose-option";
import { createWalletThroughForm } from "./helpers/create-wallet";
import { signUpFreshUser } from "./helpers/sign-up-fresh-user";
import { isDesktop } from "./helpers/viewport";

test.setTimeout(120_000);

const categoryListSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      kind: z.string(),
      parentId: z.string().nullable(),
    }),
  ),
});

const walletListSchema = z.object({
  items: z.array(z.object({ id: z.string(), name: z.string() })),
});

async function seedGroceriesTransaction(page: Page, baseURL: string) {
  const apiOrigin = process.env.VITE_API_ORIGIN;
  if (!apiOrigin) {
    throw new Error("The browser test has no API origin");
  }
  const headers = { origin: baseURL };
  const wallets = walletListSchema.parse(
    await (
      await page.request.get(`${apiOrigin}/v1/wallets`, { headers })
    ).json(),
  ).items;
  const categories = categoryListSchema.parse(
    await (
      await page.request.get(`${apiOrigin}/v1/categories`, { headers })
    ).json(),
  ).items;
  const wallet = wallets[0];
  const groceries = categories.find((item) => item.name === "Groceries");
  if (!wallet || !groceries) {
    throw new Error("Seeded wallet or Groceries category not found");
  }
  const response = await page.request.post(`${apiOrigin}/v1/transactions`, {
    headers: { ...headers, "idempotency-key": randomUUID() },
    data: {
      type: "expense",
      amount: { value: "120.00", currency: "THB" },
      walletId: wallet.id,
      categoryId: groceries.id,
      transactionDate: "2026-09-01",
      note: "Weekly groceries",
    },
  });
  expect(response.ok()).toBe(true);
  return groceries.id;
}

test.afterEach(async ({ page }) => {
  expect(
    (await page.pageErrors({ filter: "all" })).map((error) => error.stack),
  ).toEqual([]);
});

async function openCategories(page: Page, baseURL: string | undefined) {
  if (!baseURL) {
    throw new Error("The browser test has no client origin");
  }
  await signUpFreshUser(page);
  await createWalletThroughForm(page, {
    name: "Cash",
    openingAmount: "500",
    openingDate: "2026-09-01",
  });
  const groceriesId = await seedGroceriesTransaction(page, baseURL);
  await page.goto("/categories");
  return groceriesId;
}

test("Categories shows the whole tree in Expense and Income sections with family totals, sorting within levels, menus, and column persistence", {
  tag: "@matrix",
}, async ({ page, baseURL }) => {
  test.skip(!isDesktop(page), "Phone keeps its lists");
  const groceriesId = await openCategories(page, baseURL);
  await expect(
    page.getByRole("heading", { name: "Categories", level: 1 }),
  ).toBeVisible();
  await expect(page.locator("[data-slot=summary-strip]")).toHaveCount(0);

  const table = page.getByRole("table", { name: "Categories" });
  await expect(table.getByRole("columnheader")).toHaveText([
    "Category",
    "Entries",
    "Actions",
  ]);
  // The whole tree shows at once: no pager.
  await expect(page.getByLabel("Rows per page")).toHaveCount(0);
  await expect(page.getByText("46 categories").last()).toBeVisible();

  // Expense comes before Income, each headed by its own count.
  const sections = table.locator("th[scope=rowgroup]");
  await expect(sections).toHaveText([
    /^Expense · \d+ categories$/,
    /^Income · \d+ categories$/,
  ]);
  const names = table.locator("[data-category-row]");
  await expect(names.first()).toHaveText("Education");
  await expect(names.last()).toHaveText("Uncategorized");

  // A parent's Entries totals its family; a child shows its own.
  const entriesOf = (name: string) =>
    table
      .getByRole("row")
      .filter({ has: page.getByRole("button", { name, exact: true }) })
      .getByRole("cell")
      .nth(1);
  await expect(entriesOf("Groceries")).toHaveText("1");
  await expect(entriesOf("Food & Drink")).toHaveText("1");
  await expect(entriesOf("Restaurants")).toHaveText("0");

  // Protected pill and neutral tile on Uncategorized; colored tile on Groceries.
  const uncatRow = table.getByRole("row", { name: /Uncategorized/ }).first();
  await expect(uncatRow.getByText("Protected")).toBeVisible();
  await expect(uncatRow.locator("[data-hue='neutral']")).toBeVisible();
  const groceriesRow = table.getByRole("row", { name: /Groceries/ });
  await expect(groceriesRow.locator("[data-hue]")).toBeVisible();

  // Child is indented beneath its parent.
  const parentBox = await table
    .getByRole("button", { name: "Food & Drink", exact: true })
    .boundingBox();
  const childBox = await table
    .getByRole("button", { name: "Groceries", exact: true })
    .boundingBox();
  expect(childBox?.x ?? 0).toBeGreaterThan(parentBox?.x ?? 0);

  // Sorting reorders within each level; sections stay in place.
  const entriesHeader = table.getByRole("columnheader", { name: "Entries" });
  await entriesHeader.getByRole("button").click();
  await expect(entriesHeader).toHaveAttribute("aria-sort", "descending");
  await expect(names.nth(0)).toHaveText("Food & Drink");
  await expect(names.nth(1)).toHaveText("Groceries");
  await expect(sections.first()).toHaveText(/^Expense/);
  const nameHeader = table.getByRole("columnheader", { name: "Category" });
  await nameHeader.getByRole("button").click();
  await expect(nameHeader).toHaveAttribute("aria-sort", "ascending");
  await expect(names.first()).toHaveText("Education");
  await expect(sections.first()).toHaveText(/^Expense/);

  // Columns menu: Category is locked; hiding Entries persists across reload.
  await page.getByRole("button", { name: "Columns" }).click();
  const menu = page.getByRole("menu");
  const categoryToggle = menu.getByRole("menuitemcheckbox", {
    name: "Category",
  });
  await expect(categoryToggle).toBeChecked();
  await expect(categoryToggle).toBeDisabled();
  await menu.getByRole("menuitemcheckbox", { name: "Entries" }).click();
  await page.keyboard.press("Escape");
  await expect(table.getByRole("columnheader")).toHaveText([
    "Category",
    "Actions",
  ]);
  await page.reload();
  await expect(table.getByRole("columnheader")).toHaveText([
    "Category",
    "Actions",
  ]);
  expect(
    await table
      .locator("thead")
      .evaluate((el) => getComputedStyle(el).position),
  ).toBe("sticky");

  // Saving from Edit highlights the saved row.
  await table.getByRole("button", { name: "Groceries", exact: true }).click();
  const drawer = page.getByRole("dialog", { name: "Edit category" });
  await drawer.getByLabel("Name", { exact: true }).fill("Market");
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  await expect(table.getByRole("row", { name: /Market/ })).toHaveAttribute(
    "data-saved",
    "true",
  );

  // Row menu View transactions navigates to /transactions?categoryId=<id>.
  await table.getByRole("button", { name: "Actions for Market" }).click();
  await page.getByRole("menuitem", { name: "View transactions" }).click();
  await expect(page).toHaveURL(
    new RegExp(`/transactions\\?categoryId=${groceriesId}$`),
  );
});

test("Categories filters by Kind and tree-aware Usage, ignores old paging params, and recovers from invalid URLs", {
  tag: "@matrix",
}, async ({ page, baseURL }) => {
  test.skip(!isDesktop(page), "Phone keeps its lists");
  await openCategories(page, baseURL);
  const table = page.getByRole("table", { name: "Categories" });
  const sections = table.locator("th[scope=rowgroup]");
  const button = (name: string) =>
    table.getByRole("button", { name, exact: true });

  await page.getByRole("button", { name: /^Filters/ }).click();
  const filterSearch = page.getByRole("search", { name: "Filter categories" });
  await chooseOption(filterSearch.getByLabel("Kind"), "Expense");
  await chooseOption(filterSearch.getByLabel("Usage"), "Used");
  await page.keyboard.press("Escape");

  await expect(page).toHaveURL(/\/categories\?kind=expense&usage=used$/);
  await expect(sections).toHaveText(["Expense · 2 categories"]);
  await expect(page.getByText("2 of 46 categories")).toBeVisible();
  // Food & Drink stays for its used child; unused siblings hide.
  await expect(button("Food & Drink")).toBeVisible();
  await expect(button("Groceries")).toBeVisible();
  await expect(button("Restaurants")).toHaveCount(0);

  await expect(
    page.getByRole("button", { name: "Remove kind filter: Expense" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Remove usage filter: Used" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(page).toHaveURL(/\/categories$/);

  // Usage=unused keeps Food & Drink with its unused children, hiding Groceries.
  await page.goto("/categories?usage=unused");
  await expect(button("Food & Drink")).toBeVisible();
  await expect(button("Restaurants")).toBeVisible();
  await expect(button("Groceries")).toHaveCount(0);
  await expect(sections).toHaveCount(2);

  // An old paged link still loads the whole table.
  await page.goto("/categories?page=2&pageSize=10");
  await expect(page.getByText("46 categories").last()).toBeVisible();
  await expect(button("Food & Drink")).toBeVisible();
  await expect(button("Salary")).toBeVisible();

  // Invalid URL values render invalid chips + recovery Clear filters link.
  await page.goto("/categories?kind=bogus&usage=nope");
  await expect(page.getByText("Choose a valid kind.")).toBeVisible();
  await expect(page.getByText("Choose a valid usage.")).toBeVisible();
  await page.getByRole("link", { name: "Clear filters" }).click();
  await expect(page).toHaveURL(/\/categories$/);
  await expect(page.getByText("46 categories").last()).toBeVisible();
});

test("Categories families collapse with a chevron, stay closed across reloads, open under the Usage filter, and reopen for a saved child", {
  tag: "@matrix",
}, async ({ page, baseURL }) => {
  test.skip(!isDesktop(page), "Phone keeps its lists");
  await openCategories(page, baseURL);
  const table = page.getByRole("table", { name: "Categories" });
  const button = (name: string) =>
    table.getByRole("button", { name, exact: true });
  const chevrons = table.getByRole("button", { name: /^(Collapse|Expand) / });
  // A closed child stays mounted, its row collapsed to its 1px border.
  const expectCollapsed = (name: string) =>
    expect
      .poll(() =>
        button(name).evaluate(
          (el) => el.closest("tr")?.getBoundingClientRect().height,
        ),
      )
      .toBeLessThanOrEqual(1);

  // A first visit opens every family; childless parents have no chevron.
  await expect(button("Collapse Food & Drink")).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await expect(button("Collapse Transport")).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await expect(button("Groceries")).toBeVisible();
  await expect(
    table.getByRole("button", {
      name: /^(Collapse|Expand) (Education|Uncategorized)$/,
    }),
  ).toHaveCount(0);

  // Children collapse over 200ms, instantly under reduced motion.
  const transitionOf = (name: string) =>
    button(name).evaluate((el) => {
      const style = getComputedStyle(el.closest("td > div") ?? el);
      return `${style.transitionProperty} ${style.transitionDuration}`;
    });
  // The browser projects default to reduced motion.
  expect(await transitionOf("Groceries")).toMatch(/^none /);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  expect(await transitionOf("Groceries")).toBe(
    "grid-template-rows, opacity 0.2s",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });

  await button("Collapse Food & Drink").click();
  const expandFood = button("Expand Food & Drink");
  await expect(expandFood).toHaveAttribute("aria-expanded", "false");
  await expect(
    table.getByRole("row").filter({
      has: page.getByRole("button", { name: "Food & Drink", exact: true }),
    }),
  ).toContainText("Food & Drink· 4");
  await expectCollapsed("Groceries");
  // Tab skips the closed children.
  await table.getByRole("button", { name: "Actions for Food & Drink" }).focus();
  await page.keyboard.press("Tab");
  await expect(button("Gifts & donations")).toBeFocused();

  // The closed family stays closed after a reload; others stay open.
  await page.reload();
  await expect(expandFood).toHaveAttribute("aria-expanded", "false");
  await expectCollapsed("Groceries");
  await expect(button("Collapse Transport")).toHaveAttribute(
    "aria-expanded",
    "true",
  );

  // Usage opens every family and hides the chevrons; clearing it restores them.
  await page.goto("/categories?usage=unused");
  await expect(button("Restaurants")).toBeVisible();
  await expect(chevrons).toHaveCount(0);
  await page
    .getByRole("button", { name: "Remove usage filter: Unused" })
    .click();
  await expect(page).toHaveURL(/\/categories$/);
  await expect(expandFood).toHaveAttribute("aria-expanded", "false");
  await expectCollapsed("Restaurants");

  // Kind alone keeps the chevrons and the saved state.
  await page.goto("/categories?kind=expense");
  await expect(expandFood).toHaveAttribute("aria-expanded", "false");
  await expect(button("Collapse Transport")).toBeVisible();
  await expectCollapsed("Restaurants");

  // Saving a child of a closed family opens it for good and highlights the row.
  await table.getByRole("button", { name: "Actions for Food & Drink" }).click();
  await page.getByRole("menuitem", { name: "Add child category" }).click();
  const drawer = page.getByRole("dialog", { name: "New category" });
  await drawer.getByLabel("Name", { exact: true }).fill("Bakery");
  await drawer.getByRole("button", { name: "Create category" }).click();
  await expect(drawer).toHaveCount(0);
  await expect(button("Collapse Food & Drink")).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await expect(button("Bakery")).toBeVisible();
  await expect(table.getByRole("row", { name: /Bakery/ })).toHaveAttribute(
    "data-saved",
    "true",
  );
  await page.reload();
  await expect(button("Collapse Food & Drink")).toBeVisible();

  // A forced-open view never writes to the saved state, even for a saved child.
  await button("Collapse Food & Drink").click();
  await expect(expandFood).toHaveAttribute("aria-expanded", "false");
  await page.goto("/categories?usage=unused");
  await button("Restaurants").click();
  const editDrawer = page.getByRole("dialog", { name: "Edit category" });
  await editDrawer.getByLabel("Name", { exact: true }).fill("Dining out");
  await editDrawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(editDrawer).toHaveCount(0);
  await expect(table.getByRole("row", { name: /Dining out/ })).toHaveAttribute(
    "data-saved",
    "true",
  );
  await page.goto("/categories");
  await expect(expandFood).toHaveAttribute("aria-expanded", "false");
});

test("Categories toolbar search filters case- and accent-insensitively, auto-expands matching families, and offers Clear search on zero matches", {
  tag: "@matrix",
}, async ({ page, baseURL }) => {
  test.skip(!isDesktop(page), "Phone keeps its lists");
  await openCategories(page, baseURL);
  const table = page.getByRole("table", { name: "Categories" });
  const button = (name: string) =>
    table.getByRole("button", { name, exact: true });
  const search = page.getByRole("searchbox", { name: "Search categories" });
  await expect(search).toBeVisible();

  // Add an accented child under Food & Drink to verify accent-insensitive search.
  await table.getByRole("button", { name: "Actions for Food & Drink" }).click();
  await page.getByRole("menuitem", { name: "Add child category" }).click();
  const drawer = page.getByRole("dialog", { name: "New category" });
  await drawer.getByLabel("Name", { exact: true }).fill("Café");
  await drawer.getByRole("button", { name: "Create category" }).click();
  await expect(drawer).toHaveCount(0);

  // Collapse Food & Drink, then search case-insensitively: URL stays clean and family auto-expands.
  await button("Collapse Food & Drink").click();
  await expect(button("Expand Food & Drink")).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await search.fill("GROC");
  await expect(page).toHaveURL(/\/categories$/);
  await expect(button("Food & Drink")).toBeVisible();
  await expect(button("Groceries")).toBeVisible();
  await expect(button("Restaurants")).toHaveCount(0);
  await expect(
    table.getByRole("button", { name: /^(Collapse|Expand) / }),
  ).toHaveCount(0);
  await expect(page.getByText("2 of 47 categories")).toBeVisible();

  // Accent-insensitive match and cross-section match.
  await search.fill("cafe");
  await expect(button("Food & Drink")).toBeVisible();
  await expect(button("Café")).toBeVisible();

  await search.fill("uncat");
  await expect(table.locator("th[scope=rowgroup]")).toHaveText([
    "Expense · 1 category",
    "Income · 1 category",
  ]);

  // Clearing search restores Food & Drink's collapsed state.
  await search.fill("");
  await expect(button("Expand Food & Drink")).toHaveAttribute(
    "aria-expanded",
    "false",
  );

  // Zero-match state keeps Table Card and toolbar mounted and offers Clear search.
  await search.fill("zzz-no-match");
  await expect(
    page.getByRole("heading", { name: "No matching categories" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(search).toHaveValue("");
  await expect(search).toBeFocused();
  await expect(page.getByText("47 categories").last()).toBeVisible();

  // Combined URL filter + non-matching search renders Clear filters and clears both.
  await page.goto("/categories?kind=income");
  await search.fill("groc");
  await expect(
    page.getByRole("heading", { name: "No matching categories" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page).toHaveURL(/\/categories$/);
  await expect(search).toHaveValue("");
  await expect(page.getByText("47 categories").last()).toBeVisible();
});
