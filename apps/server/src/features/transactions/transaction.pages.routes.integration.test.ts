import { createTagForTest } from "@bookkeeping/application/testing/tag-fixture";
import { insertTransaction } from "@bookkeeping/application/testing/transaction-fixture";
import { setupTestDatabase } from "@bookkeeping/database/testing";
import { describe, expect, test } from "vitest";
import { createIntegrationTestApp } from "../../testing/create-integration-test-app.js";
import { createTestAuthGateway } from "../../testing/create-test-auth-gateway.js";
import { TEST_CLIENT_ORIGIN } from "../../testing/create-unit-test-app.js";
import { expectProblem } from "../../testing/expect-problem.js";
import {
  createOwner,
  postTransaction,
  TRANSACTIONS_URL,
} from "../../testing/transaction-route-fixture.js";
import {
  transactionCollectionResponseSchema,
  transactionResponseSchema,
} from "./transaction.schemas.js";

const { withRollback } = setupTestDatabase();

describe("GET /v1/transactions by page number", () => {
  test("returns a numbered, sorted page of the filtered list with its total", async () => {
    await withRollback(async (db) => {
      const app = createIntegrationTestApp(db, {
        auth: createTestAuthGateway(db),
      });
      const owner = await createOwner({ db });
      function expense(amount: bigint, recordedAt: string) {
        return insertTransaction(db, {
          ownerId: owner.ownerId,
          type: "expense",
          walletId: owner.cashId,
          categoryId: owner.childId,
          amount,
          transactionDate: "2026-09-02",
          recordedAt: new Date(recordedAt),
        });
      }
      const small = await expense(1_000n, "2026-09-02T01:00:00.000Z");
      const largeEarlier = await expense(9_000n, "2026-09-02T02:00:00.000Z");
      const largeLater = await expense(9_000n, "2026-09-02T03:00:00.000Z");
      await insertTransaction(db, {
        ownerId: owner.ownerId,
        type: "income",
        walletId: owner.cashId,
        categoryId: owner.incomeId,
        amount: 50_000n,
        transactionDate: "2026-09-03",
      });
      async function list(query: string) {
        const response = await app.request(`${TRANSACTIONS_URL}?${query}`, {
          headers: { origin: TEST_CLIENT_ORIGIN, cookie: owner.cookie },
        });
        expect(response.status).toBe(200);
        const body = transactionCollectionResponseSchema.parse(
          await response.json(),
        );
        return { ids: body.items.map((item) => item.id), page: body.page };
      }

      expect(
        await list("type=expense&sort=amount&order=desc&pageSize=10"),
      ).toEqual({
        ids: [largeLater, largeEarlier, small],
        page: { number: 1, size: 10, total: 3 },
      });
      expect((await list("type=expense&sort=amount&order=asc")).ids).toEqual([
        small,
        largeEarlier,
        largeLater,
      ]);
      expect(
        await list("type=expense&sort=amount&order=asc&page=2&pageSize=10"),
      ).toEqual({
        ids: [],
        page: { number: 2, size: 10, total: 3 },
      });
      expect((await list("type=expense&order=asc")).ids).toEqual([
        small,
        largeEarlier,
        largeLater,
      ]);
      expect((await list("type=expense&order=desc")).ids).toEqual([
        largeLater,
        largeEarlier,
        small,
      ]);
      expect((await list("")).page).toEqual({
        number: 1,
        size: 50,
        total: 4,
      });
    });
  });

  test("rejects an out-of-range page or page size, an unknown sort, and the former cursor", async () => {
    await withRollback(async (db) => {
      const app = createIntegrationTestApp(db, {
        auth: createTestAuthGateway(db),
      });
      const owner = await createOwner({ db });
      for (const query of [
        "page=0",
        "page=-1",
        "page=1.5",
        "page=99999999999999999999",
        "pageSize=20",
        "pageSize=0",
        "sort=category",
        "order=up",
        "page=2&limit=10",
        "sort=amount&cursor=opaque",
      ]) {
        await expectProblem(
          await app.request(`${TRANSACTIONS_URL}?${query}`, {
            headers: { origin: TEST_CLIENT_ORIGIN, cookie: owner.cookie },
          }),
          { status: 400, code: "bad-request" },
        );
      }
    });
  });

  test("returns filtered summary totals and counts alongside items and page", async () => {
    await withRollback(async (db) => {
      const app = createIntegrationTestApp(db, {
        auth: createTestAuthGateway(db),
      });
      const owner = await createOwner({ db });
      const tagId = await createTagForTest(db, {
        ownerId: owner.ownerId,
        name: "groceries",
      });
      function thb(value: string) {
        return { value, currency: "THB" as const };
      }

      // Tagged expense 60.00 in cash under childId (2026-09-02)
      const expenseResponse = await postTransaction(app, {
        cookie: owner.cookie,
        idempotencyKey: "http-summary-tagged-expense",
        body: {
          type: "expense",
          amount: thb("60.00"),
          walletId: owner.cashId,
          categoryId: owner.childId,
          transactionDate: "2026-09-02",
          note: "",
          tagIds: [tagId],
        },
      });
      expect(expenseResponse.status).toBe(201);
      const taggedExpense = transactionResponseSchema.parse(
        await expenseResponse.json(),
      );

      // Income 100.00 in cash (2026-09-01)
      await insertTransaction(db, {
        ownerId: owner.ownerId,
        type: "income",
        walletId: owner.cashId,
        categoryId: owner.incomeId,
        amount: 10_000n,
        transactionDate: "2026-09-01",
      });
      // Refund 15.00 in bank against tagged expense (2026-09-04)
      await insertTransaction(db, {
        ownerId: owner.ownerId,
        type: "refund",
        walletId: owner.bankId,
        refundOfTransactionId: taggedExpense.id,
        amount: 1_500n,
        transactionDate: "2026-09-04",
      });
      // Transfer 30.00 cash -> bank (2026-09-03)
      await insertTransaction(db, {
        ownerId: owner.ownerId,
        type: "transfer",
        walletId: owner.cashId,
        destinationWalletId: owner.bankId,
        amount: 3_000n,
        transactionDate: "2026-09-03",
      });

      async function getSummary(query: string) {
        const suffix = query ? `?${query}` : "";
        const response = await app.request(`${TRANSACTIONS_URL}${suffix}`, {
          headers: { origin: TEST_CLIENT_ORIGIN, cookie: owner.cookie },
        });
        expect(response.status).toBe(200);
        const parsed = transactionCollectionResponseSchema.parse(
          await response.json(),
        );
        return { rawSummary: parsed.summary, parsed };
      }

      const allTime = await getSummary("");
      expect(allTime.rawSummary).toEqual({
        income: thb("100.00"),
        netExpenses: thb("45.00"),
        net: thb("55.00"),
        incomeCount: 1,
        expenseCount: 1,
        refundCount: 1,
      });
      expect(allTime.parsed.page).toEqual({ number: 1, size: 50, total: 4 });

      // Invariance across page and sort
      const page2 = await getSummary(
        "page=2&pageSize=10&sort=amount&order=asc",
      );
      expect(page2.rawSummary).toEqual(allTime.rawSummary);

      // Tag filter matches expense + refund
      const byTag = await getSummary(`tagId=${tagId}`);
      expect(byTag.rawSummary).toEqual({
        income: thb("0.00"),
        netExpenses: thb("45.00"),
        net: thb("-45.00"),
        incomeCount: 0,
        expenseCount: 1,
        refundCount: 1,
      });
      expect(byTag.parsed.page.total).toBe(2);

      // Type=transfer returns 0 amounts and 0 counts
      const transfers = await getSummary("type=transfer");
      expect(transfers.rawSummary).toEqual({
        income: thb("0.00"),
        netExpenses: thb("0.00"),
        net: thb("0.00"),
        incomeCount: 0,
        expenseCount: 0,
        refundCount: 0,
      });
      expect(transfers.parsed.page.total).toBe(1);
    });
  });
});
