import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";

export interface ExpectedSummary {
  income: string;
  incomeCaption: string;
  netExpenses: string;
  netExpensesCaption: string;
  net: string;
  netCaption: string;
}

/** Asserts the three desktop transaction summary cards' figures and captions. */
export async function expectSummary(
  page: Page,
  expected: Readonly<ExpectedSummary>,
): Promise<void> {
  const incomeCard = page.getByRole("region", { name: "Income" });
  const expensesCard = page.getByRole("region", { name: "Net expenses" });
  const netCard = page.getByRole("region", { name: "Net", exact: true });
  await expect(incomeCard).toContainText(expected.income);
  await expect(incomeCard).toContainText(expected.incomeCaption);
  await expect(expensesCard).toContainText(expected.netExpenses);
  await expect(expensesCard).toContainText(expected.netExpensesCaption);
  await expect(netCard).toContainText(expected.net);
  await expect(netCard).toContainText(expected.netCaption);
}
