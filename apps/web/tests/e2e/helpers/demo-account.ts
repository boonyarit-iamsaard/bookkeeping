import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { z } from "zod";

const credentialsSchema = z.object({ email: z.string(), password: z.string() });
const walletsSchema = z.object({
  items: z.array(z.object({ id: z.string(), name: z.string() })),
});
const transactionsSchema = z.object({
  items: z.array(z.object({ id: z.string(), type: z.string() })),
});

/** The test API writes the seeded demo Account's credentials to this file. */
export async function readDemoCredentials() {
  const file = process.env.TEST_DEMO_CREDENTIALS_FILE;
  if (!file) {
    throw new Error("The test needs TEST_DEMO_CREDENTIALS_FILE");
  }
  return credentialsSchema.parse(JSON.parse(await readFile(file, "utf8")));
}

/** Signs in as the demo Account the test API seeded at startup. */
export async function signInAsDemoAccount(page: Readonly<Page>) {
  const { email, password } = await readDemoCredentials();
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(
    page.getByRole("heading", { name: "Home", exact: true }),
  ).toBeVisible();
}

async function fetchDemoPath(page: Readonly<Page>, path: string) {
  const response = await page.request.get(
    `${process.env.VITE_API_ORIGIN}/v1/${path}`,
    { headers: { origin: new URL(page.url()).origin } },
  );
  return response.json();
}

/** The sample ledger's Cash wallet id, for a route that names it as `:cash`. */
export async function cashWalletId(page: Readonly<Page>): Promise<string> {
  const cash = walletsSchema
    .parse(await fetchDemoPath(page, "wallets"))
    .items.find((wallet) => wallet.name === "Cash");
  if (!cash) {
    throw new Error("The sample ledger has no Cash wallet");
  }
  return cash.id;
}

/** One transaction id from the sample ledger, for detail and edit routes. */
export async function firstTransactionId(
  page: Readonly<Page>,
): Promise<string> {
  const first = transactionsSchema.parse(
    await fetchDemoPath(page, "transactions?pageSize=10"),
  ).items[0];
  if (!first) {
    throw new Error("The sample ledger has no transactions");
  }
  return first.id;
}

/** One expense id from the sample ledger, for its Correction and Refund routes. */
export async function firstExpenseId(page: Readonly<Page>): Promise<string> {
  const expense = transactionsSchema
    .parse(await fetchDemoPath(page, "transactions?pageSize=50"))
    .items.find((transaction) => transaction.type === "expense");
  if (!expense) {
    throw new Error("The sample ledger has no expense");
  }
  return expense.id;
}
