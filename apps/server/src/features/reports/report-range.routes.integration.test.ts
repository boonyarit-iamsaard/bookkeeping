import { insertTransaction } from "@bookkeeping/application/testing/transaction-fixture";
import type { Database } from "@bookkeeping/database/connection";
import { setupTestDatabase } from "@bookkeeping/database/testing";
import type { Hono } from "hono";
import { describe, expect, test } from "vitest";
import type { AppEnv } from "../../core/http/request-context.js";
import {
  createIntegrationTestApp,
  TEST_API_ORIGIN,
} from "../../testing/create-integration-test-app.js";
import { createTestAuthGateway } from "../../testing/create-test-auth-gateway.js";
import { TEST_CLIENT_ORIGIN } from "../../testing/create-unit-test-app.js";
import { expectProblem } from "../../testing/expect-problem.js";
import type { ReportRequest } from "../../testing/report-fixture.js";
import {
  createOwner,
  defaultCategories,
} from "../../testing/report-fixture.js";
import {
  dailyBreakdownResponseSchema,
  rangeCategorySpendingResponseSchema,
  rangeReportResponseSchema,
} from "./report-range.routes.js";

const { withRollback } = setupTestDatabase();

interface RangeReportRequest extends ReportRequest {
  path: string;
}

function getReport(
  app: Hono<AppEnv>,
  { path, cookie, query }: Readonly<RangeReportRequest>,
) {
  return app.request(
    `${TEST_API_ORIGIN}/v1/reports/${path}${query ? `?${query}` : ""}`,
    { headers: { origin: TEST_CLIENT_ORIGIN, ...(cookie ? { cookie } : {}) } },
  );
}

const zero = { value: "0.00", currency: "THB" };

describe("GET /v1/reports/range", () => {
  test("serializes the caller's range as canonical money, leaving other owners out", async () => {
    await withRollback(async (db) => {
      const app = createIntegrationTestApp(db, {
        auth: createTestAuthGateway(db),
      });
      const owner = await createOwner({ db });
      const foreign = await createOwner({ db });
      const categories = await defaultCategories(db, owner.ownerId);
      const foreignCategories = await defaultCategories(db, foreign.ownerId);
      interface Recorded {
        type: "income" | "expense";
        amount: bigint;
        transactionDate: string;
      }
      const record = ({ type, amount, transactionDate }: Recorded) =>
        insertTransaction(db, {
          ownerId: owner.ownerId,
          type,
          walletId: owner.cashId,
          categoryId:
            type === "income" ? categories.income : categories.expense,
          amount,
          transactionDate,
        });
      await record({
        type: "income",
        amount: 100_000n,
        transactionDate: "2026-09-30",
      });
      await record({
        type: "expense",
        amount: 30_000n,
        transactionDate: "2026-10-02",
      });
      await record({
        type: "expense",
        amount: 99_000n,
        transactionDate: "2026-10-03",
      });
      await record({
        type: "expense",
        amount: 99_000n,
        transactionDate: "2026-09-29",
      });
      await insertTransaction(db, {
        ownerId: foreign.ownerId,
        type: "income",
        walletId: foreign.cashId,
        categoryId: foreignCategories.income,
        amount: 777_000n,
        transactionDate: "2026-10-01",
      });

      const response = await getReport(app, {
        path: "range",
        cookie: owner.cookie,
        query: "start=2026-09-30&end=2026-10-02",
      });

      expect(response.status).toBe(200);
      expect(rangeReportResponseSchema.parse(await response.json())).toEqual({
        start: "2026-09-30",
        end: "2026-10-02",
        income: { value: "1000.00", currency: "THB" },
        grossExpenses: { value: "300.00", currency: "THB" },
        refunds: zero,
        netExpenses: { value: "300.00", currency: "THB" },
        net: { value: "700.00", currency: "THB" },
        transactionCount: 2,
      });
    });
  });

  test("a start after the end is a bad request", async () => {
    await withRollback(async (db) => {
      const app = createIntegrationTestApp(db, {
        auth: createTestAuthGateway(db),
      });
      const owner = await createOwner({ db });

      await expectProblem(
        await getReport(app, {
          path: "range",
          cookie: owner.cookie,
          query: "start=2026-09-11&end=2026-09-10",
        }),
        { status: 400, code: "bad-request" },
      );
    });
  });

  test("an unauthenticated request is unauthorized", async () => {
    await withRollback(async (db) => {
      const app = createIntegrationTestApp(db, {
        auth: createTestAuthGateway(db),
      });

      await expectProblem(
        await getReport(app, {
          path: "range",
          query: "start=2026-09-01&end=2026-09-10",
        }),
        { status: 401, code: "unauthenticated" },
      );
    });
  });
});

async function recordExpense(db: Database) {
  const owner = await createOwner({ db });
  const categories = await defaultCategories(db, owner.ownerId);
  await insertTransaction(db, {
    ownerId: owner.ownerId,
    type: "expense",
    walletId: owner.cashId,
    categoryId: categories.expense,
    amount: 12_345n,
    transactionDate: "2026-09-02",
  });
  return owner;
}

describe("GET /v1/reports/days", () => {
  test("serializes each day of the month as canonical money", async () => {
    await withRollback(async (db) => {
      const app = createIntegrationTestApp(db, {
        auth: createTestAuthGateway(db),
      });
      const owner = await recordExpense(db);

      const response = await getReport(app, {
        path: "days",
        cookie: owner.cookie,
        query: "month=2026-09",
      });
      const breakdown = dailyBreakdownResponseSchema.parse(
        await response.json(),
      );

      expect(response.status).toBe(200);
      expect(breakdown.month).toBe("2026-09");
      expect(breakdown.days).toHaveLength(30);
      expect(breakdown.days[1]).toEqual({
        date: "2026-09-02",
        income: zero,
        grossExpenses: { value: "123.45", currency: "THB" },
        refunds: zero,
        netExpenses: { value: "123.45", currency: "THB" },
        net: { value: "-123.45", currency: "THB" },
        transactionCount: 1,
      });
    });
  });

  test("a malformed month is a bad request", async () => {
    await withRollback(async (db) => {
      const app = createIntegrationTestApp(db, {
        auth: createTestAuthGateway(db),
      });
      const owner = await createOwner({ db });

      await expectProblem(
        await getReport(app, {
          path: "days",
          cookie: owner.cookie,
          query: "month=2026-13",
        }),
        { status: 400, code: "bad-request" },
      );
    });
  });
});

describe("GET /v1/reports/category-spending/range", () => {
  test("serializes the range's Category spending as canonical money", async () => {
    await withRollback(async (db) => {
      const app = createIntegrationTestApp(db, {
        auth: createTestAuthGateway(db),
      });
      const owner = await recordExpense(db);

      const response = await getReport(app, {
        path: "category-spending/range",
        cookie: owner.cookie,
        query: "start=2026-09-01&end=2026-09-02",
      });
      const spending = rangeCategorySpendingResponseSchema.parse(
        await response.json(),
      );

      expect(response.status).toBe(200);
      expect(spending).toMatchObject({
        start: "2026-09-01",
        end: "2026-09-02",
        netExpenses: { value: "123.45", currency: "THB" },
        shareBase: { value: "123.45", currency: "THB" },
      });
      expect(spending.parents).toHaveLength(1);
    });
  });

  test("an impossible date is a bad request", async () => {
    await withRollback(async (db) => {
      const app = createIntegrationTestApp(db, {
        auth: createTestAuthGateway(db),
      });
      const owner = await createOwner({ db });

      await expectProblem(
        await getReport(app, {
          path: "category-spending/range",
          cookie: owner.cookie,
          query: "start=2026-02-30&end=2026-03-01",
        }),
        { status: 400, code: "bad-request" },
      );
    });
  });
});
