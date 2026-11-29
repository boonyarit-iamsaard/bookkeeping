import type { Database } from "@bookkeeping/database/connection";
import { setupTestDatabase } from "@bookkeeping/database/testing";
import { describe, expect, test } from "vitest";
import { createTagForTest } from "../testing/tag-fixture";
import { insertTransaction } from "../testing/transaction-fixture";
import type { OwnerFixture } from "../testing/transaction-suite-fixture";
import { setupOwner } from "../testing/transaction-suite-fixture";
import { createTransaction } from "./transaction";
import type { ListNumberedTransactionPageOptions } from "./transaction-reads";
import { listNumberedTransactionPage } from "./transaction-reads";

const { withRollback } = setupTestDatabase();

type PageQuery = Omit<ListNumberedTransactionPageOptions, "ownerId">;

const NEWEST_FIRST: PageQuery = {
  page: 1,
  pageSize: 50,
  sort: "date",
  order: "desc",
};

async function idsOf(
  db: Database,
  query: Partial<PageQuery> & Pick<OwnerFixture, "ownerId">,
) {
  const page = await listNumberedTransactionPage(db, {
    ...NEWEST_FIRST,
    ...query,
  });
  return { ids: page.items.map((item) => item.id), total: page.total };
}

describe("listNumberedTransactionPage", () => {
  test("pages by number with the total of the filtered list", async () => {
    await withRollback(async (db) => {
      const owner = await setupOwner(db);
      const ids: string[] = [];
      for (const day of ["01", "02", "03", "04", "05"]) {
        ids.push(
          await insertTransaction(db, {
            ownerId: owner.ownerId,
            type: "expense",
            walletId: owner.cashId,
            categoryId: owner.childId,
            transactionDate: `2026-09-${day}`,
          }),
        );
      }
      await insertTransaction(db, {
        ownerId: owner.ownerId,
        type: "income",
        walletId: owner.cashId,
        categoryId: owner.incomeId,
        transactionDate: "2026-09-06",
      });
      const [first, second, third, fourth, fifth] = ids;

      expect(
        await idsOf(db, {
          ownerId: owner.ownerId,
          type: "expense",
          page: 1,
          pageSize: 2,
        }),
      ).toEqual({ ids: [fifth, fourth], total: 5 });
      expect(
        await idsOf(db, {
          ownerId: owner.ownerId,
          type: "expense",
          page: 3,
          pageSize: 2,
        }),
      ).toEqual({ ids: [first], total: 5 });
      expect(
        await idsOf(db, {
          ownerId: owner.ownerId,
          type: "expense",
          page: 4,
          pageSize: 2,
        }),
      ).toEqual({ ids: [], total: 5 });
      expect(
        await idsOf(db, {
          ownerId: owner.ownerId,
          type: "expense",
          from: "2026-09-02",
          to: "2026-09-03",
          order: "asc",
        }),
      ).toEqual({ ids: [second, third], total: 2 });
    });
  });

  test("sorts by date or amount either way, breaking ties by recording time then id", async () => {
    await withRollback(async (db) => {
      const owner = await setupOwner(db);
      function insert({
        amount,
        recordedAt,
        type = "expense",
      }: {
        amount: bigint;
        recordedAt: string;
        type?: "expense" | "income";
      }) {
        return insertTransaction(db, {
          ownerId: owner.ownerId,
          type,
          walletId: owner.cashId,
          categoryId: type === "expense" ? owner.childId : owner.incomeId,
          amount,
          transactionDate: "2026-09-02",
          recordedAt: new Date(recordedAt),
        });
      }
      const small = await insert({
        amount: 1_000n,
        recordedAt: "2026-09-02T01:00:00.000Z",
      });
      const largeEarlier = await insert({
        amount: 9_000n,
        recordedAt: "2026-09-02T02:00:00.000Z",
      });
      const largeIncome = await insert({
        amount: 9_000n,
        recordedAt: "2026-09-02T03:00:00.000Z",
        type: "income",
      });
      const sameTime = [
        await insert({
          amount: 5_000n,
          recordedAt: "2026-09-02T04:00:00.000Z",
        }),
        await insert({
          amount: 5_000n,
          recordedAt: "2026-09-02T04:00:00.000Z",
        }),
      ].sort();

      expect(
        (
          await idsOf(db, {
            ownerId: owner.ownerId,
            sort: "amount",
            order: "desc",
          })
        ).ids,
      ).toEqual([largeIncome, largeEarlier, sameTime[1], sameTime[0], small]);
      expect(
        (
          await idsOf(db, {
            ownerId: owner.ownerId,
            sort: "amount",
            order: "asc",
          })
        ).ids,
      ).toEqual([small, sameTime[0], sameTime[1], largeEarlier, largeIncome]);
      expect(
        (
          await idsOf(db, {
            ownerId: owner.ownerId,
            sort: "date",
            order: "desc",
          })
        ).ids,
      ).toEqual([sameTime[1], sameTime[0], largeIncome, largeEarlier, small]);
      expect(
        (
          await idsOf(db, {
            ownerId: owner.ownerId,
            sort: "date",
            order: "asc",
          })
        ).ids,
      ).toEqual([small, largeEarlier, largeIncome, sameTime[0], sameTime[1]]);
    });
  });

  test("summarizes all matching transactions independently of page and sort", async () => {
    await withRollback(async (db) => {
      const owner = await setupOwner(db);
      const tagged = await createTagForTest(db, {
        ownerId: owner.ownerId,
        name: "groceries",
      });
      // Income 100.00 in cash (2026-09-01)
      await insertTransaction(db, {
        ownerId: owner.ownerId,
        type: "income",
        walletId: owner.cashId,
        categoryId: owner.incomeId,
        amount: 10_000n,
        transactionDate: "2026-09-01",
      });
      // Income 50.00 in bank (2026-09-05)
      await insertTransaction(db, {
        ownerId: owner.ownerId,
        type: "income",
        walletId: owner.bankId,
        categoryId: owner.incomeId,
        amount: 5_000n,
        transactionDate: "2026-09-05",
      });
      // Tagged expense 60.00 in cash under childId (2026-09-02)
      const createdExpense = await createTransaction(db, {
        ownerId: owner.ownerId,
        idempotencyKey: "summary-tagged-expense",
        type: "expense",
        walletId: owner.cashId,
        categoryId: owner.childId,
        amount: 6_000n,
        transactionDate: "2026-09-02",
        note: "",
        tagIds: [tagged],
      });
      if (!createdExpense.ok) {
        throw new Error(
          `Expected expense to save: ${createdExpense.error.code}`,
        );
      }
      // Untagged expense 20.00 in bank under parentId (2026-09-03)
      await insertTransaction(db, {
        ownerId: owner.ownerId,
        type: "expense",
        walletId: owner.bankId,
        categoryId: owner.parentId,
        amount: 2_000n,
        transactionDate: "2026-09-03",
      });
      // Refund 15.00 in bank against tagged expense (2026-09-04)
      await insertTransaction(db, {
        ownerId: owner.ownerId,
        type: "refund",
        walletId: owner.bankId,
        refundOfTransactionId: createdExpense.value.id,
        amount: 1_500n,
        transactionDate: "2026-09-04",
      });
      // Transfer 30.00 cash -> bank (2026-09-03), excluded from summary figures
      await insertTransaction(db, {
        ownerId: owner.ownerId,
        type: "transfer",
        walletId: owner.cashId,
        destinationWalletId: owner.bankId,
        amount: 3_000n,
        transactionDate: "2026-09-03",
      });

      const allTimeSummary = {
        income: 15_000n,
        netExpenses: 6_500n, // 6_000 + 2_000 - 1_500
        net: 8_500n, // 15_000 - 6_500
        incomeCount: 2,
        expenseCount: 2,
        refundCount: 1,
      };

      const page1 = await listNumberedTransactionPage(db, {
        ...NEWEST_FIRST,
        ownerId: owner.ownerId,
        page: 1,
        pageSize: 10,
      });
      expect(page1.total).toBe(6);
      expect(page1.summary).toEqual(allTimeSummary);

      const page2AmountAsc = await listNumberedTransactionPage(db, {
        ownerId: owner.ownerId,
        page: 2,
        pageSize: 2,
        sort: "amount",
        order: "asc",
      });
      expect(page2AmountAsc.total).toBe(6);
      expect(page2AmountAsc.summary).toEqual(allTimeSummary);

      // Date range filter (2026-09-02..2026-09-04)
      const ranged = await listNumberedTransactionPage(db, {
        ...NEWEST_FIRST,
        ownerId: owner.ownerId,
        from: "2026-09-02",
        to: "2026-09-04",
      });
      expect(ranged.total).toBe(4);
      expect(ranged.summary).toEqual({
        income: 0n,
        netExpenses: 6_500n,
        net: -6_500n,
        incomeCount: 0,
        expenseCount: 2,
        refundCount: 1,
      });

      // Wallet filter (cash: source or destination)
      const cashOnly = await listNumberedTransactionPage(db, {
        ...NEWEST_FIRST,
        ownerId: owner.ownerId,
        walletId: owner.cashId,
      });
      expect(cashOnly.total).toBe(3);
      expect(cashOnly.summary).toEqual({
        income: 10_000n,
        netExpenses: 6_000n,
        net: 4_000n,
        incomeCount: 1,
        expenseCount: 1,
        refundCount: 0,
      });

      // Category filter on parent matches parent + child + refund of child
      const parentCategory = await listNumberedTransactionPage(db, {
        ...NEWEST_FIRST,
        ownerId: owner.ownerId,
        categoryId: owner.parentId,
      });
      expect(parentCategory.total).toBe(3);
      expect(parentCategory.summary).toEqual({
        income: 0n,
        netExpenses: 6_500n,
        net: -6_500n,
        incomeCount: 0,
        expenseCount: 2,
        refundCount: 1,
      });

      // Tag filter matches expense AND its linked refund
      const byTag = await listNumberedTransactionPage(db, {
        ...NEWEST_FIRST,
        ownerId: owner.ownerId,
        tagIds: [tagged],
      });
      expect(byTag.total).toBe(2);
      expect(byTag.summary).toEqual({
        income: 0n,
        netExpenses: 4_500n,
        net: -4_500n,
        incomeCount: 0,
        expenseCount: 1,
        refundCount: 1,
      });

      // Type=transfer returns zero amounts and zero counts
      const transfersOnly = await listNumberedTransactionPage(db, {
        ...NEWEST_FIRST,
        ownerId: owner.ownerId,
        type: "transfer",
      });
      expect(transfersOnly.total).toBe(1);
      expect(transfersOnly.summary).toEqual({
        income: 0n,
        netExpenses: 0n,
        net: 0n,
        incomeCount: 0,
        expenseCount: 0,
        refundCount: 0,
      });

      // Type=refund produces negative netExpenses and positive net
      const refundsOnly = await listNumberedTransactionPage(db, {
        ...NEWEST_FIRST,
        ownerId: owner.ownerId,
        type: "refund",
      });
      expect(refundsOnly.total).toBe(1);
      expect(refundsOnly.summary).toEqual({
        income: 0n,
        netExpenses: -1_500n,
        net: 1_500n,
        incomeCount: 0,
        expenseCount: 0,
        refundCount: 1,
      });
    });
  });
});
