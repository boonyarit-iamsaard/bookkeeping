import type { Page } from "@playwright/test";
import { chooseDate } from "./choose-date";
import { expectSavedRecord } from "./expect-saved-record";

export function monthName(month: string, style: "short" | "long") {
  return new Date(`${month}-01T00:00:00Z`).toLocaleString("en-US", {
    month: style,
    ...(style === "long" && { year: "numeric" }),
    timeZone: "UTC",
  });
}

/** `today`'s month and the one before it, as YYYY-MM. */
export function monthsOf(today: string) {
  const start = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
  start.setUTCMonth(start.getUTCMonth() - 1);
  return {
    thisMonth: today.slice(0, 7),
    lastMonth: start.toISOString().slice(0, 7),
  };
}

export async function recordThroughForm(
  page: Page,
  { type, amount, date }: { type?: "Income"; amount: string; date?: string },
) {
  await page.goto("/transactions/new");
  if (type) {
    await page.getByRole("radio", { name: type }).click();
  }
  await page.getByLabel("Amount").fill(amount);
  if (date) {
    await chooseDate(page.getByLabel("Date", { exact: true }), date);
  }
  await page.getByRole("button", { name: "Save", exact: true }).click();
  return expectSavedRecord(page);
}
