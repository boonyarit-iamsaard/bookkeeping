import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { z } from "zod";

const idSchema = z.object({ id: z.string() });

export interface SeedWalletOptions {
  name: string;
  type: "cash" | "bank_account" | "e_wallet";
  openingAmount: string;
  openingDate: string;
  savings?: boolean;
  archived?: boolean;
}

export async function seedWallets(
  page: Page,
  wallets: readonly SeedWalletOptions[],
): Promise<void> {
  const apiOrigin = process.env.VITE_API_ORIGIN;
  if (!apiOrigin) {
    throw new Error("The browser test has no API origin");
  }
  const headers = { origin: new URL(page.url()).origin };
  for (const wallet of wallets) {
    const response = await page.request.post(`${apiOrigin}/v1/wallets`, {
      headers: { ...headers, "idempotency-key": randomUUID() },
      data: {
        name: wallet.name,
        type: wallet.type,
        openingAmount: { value: wallet.openingAmount, currency: "THB" },
        openingDate: wallet.openingDate,
        savings: wallet.savings ?? false,
      },
    });
    expect(response.ok()).toBe(true);
    const { id } = idSchema.parse(await response.json());
    if (wallet.archived) {
      const archiveResponse = await page.request.patch(
        `${apiOrigin}/v1/wallets/${id}`,
        {
          headers,
          data: { archived: true },
        },
      );
      expect(archiveResponse.ok()).toBe(true);
    }
  }
}
