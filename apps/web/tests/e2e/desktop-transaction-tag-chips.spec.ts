import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { z } from "zod";
import { createWalletThroughForm } from "./helpers/create-wallet";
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

/** The signed-in page's reads and creates against the test API. */
function apiClient(page: Page) {
  const apiOrigin = process.env.VITE_API_ORIGIN;
  const headers = { origin: new URL(page.url()).origin };
  async function read(path: string) {
    return itemsSchema.parse(
      await (
        await page.request.get(`${apiOrigin}/v1/${path}`, { headers })
      ).json(),
    ).items;
  }
  async function post(path: string, data: object) {
    const response = await page.request.post(`${apiOrigin}/v1/${path}`, {
      headers: { ...headers, "idempotency-key": randomUUID() },
      data,
    });
    expect(response.ok()).toBe(true);
    return idSchema.parse(await response.json()).id;
  }
  return { read, post };
}

test("clicking a row tag chip preserves all active filters and resets to page 1", {
  tag: "@matrix",
}, async ({ page }) => {
  test.skip(!isDesktop(page), "Phone keeps its month sections");
  await signUpFreshUser(page);
  await createWalletThroughForm(page, {
    name: "Cash",
    openingAmount: "5000",
    openingDate: "2026-09-01",
  });
  const { read, post } = apiClient(page);
  const cash = (await read("wallets")).find(
    (wallet) => wallet.name === "Cash",
  )?.id;
  const restaurants = (await read("categories")).find(
    (item) => item.name === "Restaurants",
  )?.id;
  if (!(cash && restaurants)) {
    throw new Error("The seeded wallet or category was not found");
  }
  const firstTagId = await post("tags", { name: "Coffee" });
  const secondTagId = await post("tags", { name: "Snacks" });
  for (let index = 1; index <= 11; index += 1) {
    await post("transactions", {
      type: "expense",
      amount: { value: `${index}.00`, currency: "THB" },
      walletId: cash,
      categoryId: restaurants,
      transactionDate: "2026-09-10",
      note: `Tagged ${index}`,
      tagIds: [firstTagId, secondTagId],
    });
  }

  await page.goto(
    `/transactions?from=2026-09-01&to=2026-09-30&walletId=${cash}&type=expense&categoryId=${restaurants}&tagId=${secondTagId}&sort=amount&order=asc&pageSize=10&page=2`,
  );
  const rows = page.locator("[data-transaction-row]");
  await expect(rows).toHaveCount(1);

  await rows
    .first()
    .getByRole("link", { name: "Show transactions tagged Coffee" })
    .click();

  await expect
    .poll(() => {
      const url = new URL(page.url());
      return {
        from: url.searchParams.get("from"),
        to: url.searchParams.get("to"),
        walletId: url.searchParams.get("walletId"),
        type: url.searchParams.get("type"),
        categoryId: url.searchParams.get("categoryId"),
        sort: url.searchParams.get("sort"),
        order: url.searchParams.get("order"),
        pageSize: url.searchParams.get("pageSize"),
        page: url.searchParams.get("page"),
        tagId: url.searchParams.get("tagId"),
      };
    })
    .toEqual({
      from: "2026-09-01",
      to: "2026-09-30",
      walletId: cash,
      type: "expense",
      categoryId: restaurants,
      sort: "amount",
      order: "asc",
      pageSize: "10",
      page: null,
      tagId: JSON.stringify([secondTagId, firstTagId]),
    });
  await expect(rows).toHaveCount(10);
});
