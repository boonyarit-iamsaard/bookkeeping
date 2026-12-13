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
  categorySpendingResponseSchema,
  monthlyReportResponseSchema,
} from "./report.routes.js";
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
  test("totals both ends of a range across a month boundary, leaving other owners out", async () => {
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

  test("reports an empty range as zeros", async () => {
    await withRollback(async (db) => {
      const app = createIntegrationTestApp(db, {
        auth: createTestAuthGateway(db),
      });
      const owner = await createOwner({ db });

      const response = await getReport(app, {
        path: "range",
        cookie: owner.cookie,
        query: "start=2026-09-10&end=2026-09-10",
      });

      expect(rangeReportResponseSchema.parse(await response.json())).toEqual({
        start: "2026-09-10",
        end: "2026-09-10",
        income: zero,
        grossExpenses: zero,
        refunds: zero,
        netExpenses: zero,
        net: zero,
        transactionCount: 0,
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

/** Income on the 1st, a large expense on the 2nd refunded on the 3rd, a transfer, and next month's expense. */
async function recordSeptember(db: Database) {
  const owner = await createOwner({ db });
  const categories = await defaultCategories(db, owner.ownerId);
  await insertTransaction(db, {
    ownerId: owner.ownerId,
    type: "income",
    walletId: owner.cashId,
    categoryId: categories.income,
    amount: 9_999_999_999n,
    transactionDate: "2026-09-01",
  });
  const expense = await insertTransaction(db, {
    ownerId: owner.ownerId,
    type: "expense",
    walletId: owner.cashId,
    categoryId: categories.expense,
    amount: 9_999_999_999n,
    transactionDate: "2026-09-02",
  });
  await insertTransaction(db, {
    ownerId: owner.ownerId,
    type: "refund",
    walletId: owner.bankId,
    refundOfTransactionId: expense,
    amount: 1_000n,
    transactionDate: "2026-09-03",
  });
  await insertTransaction(db, {
    ownerId: owner.ownerId,
    type: "transfer",
    walletId: owner.cashId,
    destinationWalletId: owner.bankId,
    amount: 50_000n,
    transactionDate: "2026-09-03",
  });
  await insertTransaction(db, {
    ownerId: owner.ownerId,
    type: "expense",
    walletId: owner.cashId,
    categoryId: categories.expense,
    amount: 7_000n,
    transactionDate: "2026-10-01",
  });
  return owner;
}

describe("GET /v1/reports/days", () => {
  test("reports every day of the month, refunds on their own date, summing to the monthly report", async () => {
    await withRollback(async (db) => {
      const app = createIntegrationTestApp(db, {
        auth: createTestAuthGateway(db),
      });
      const owner = await recordSeptember(db);

      const breakdown = dailyBreakdownResponseSchema.parse(
        await (
          await getReport(app, {
            path: "days",
            cookie: owner.cookie,
            query: "month=2026-09",
          })
        ).json(),
      );
      const monthly = monthlyReportResponseSchema.parse(
        await (
          await getReport(app, {
            path: "monthly",
            cookie: owner.cookie,
            query: "month=2026-09",
          })
        ).json(),
      );

      expect(breakdown.month).toBe("2026-09");
      expect(breakdown.days.map((day) => day.date)).toEqual(
        Array.from(
          { length: 30 },
          (_, index) => `2026-09-${String(index + 1).padStart(2, "0")}`,
        ),
      );
      expect(
        breakdown.days.slice(0, 4).map((day) => day.netExpenses.value),
      ).toEqual(["0.00", "99999999.99", "-10.00", "0.00"]);
      expect(breakdown.days[2]?.transactionCount).toBe(1);
      expect(monthly.netExpenses.value).toBe("99999989.99");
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
  test("a whole month's range equals the month's Category spending", async () => {
    await withRollback(async (db) => {
      const app = createIntegrationTestApp(db, {
        auth: createTestAuthGateway(db),
      });
      const owner = await recordSeptember(db);

      const response = await getReport(app, {
        path: "category-spending/range",
        cookie: owner.cookie,
        query: "start=2026-09-01&end=2026-09-30",
      });
      const range = rangeCategorySpendingResponseSchema.parse(
        await response.json(),
      );
      const { month, ...monthFigures } = categorySpendingResponseSchema.parse(
        await (
          await getReport(app, {
            path: "category-spending",
            cookie: owner.cookie,
            query: "month=2026-09",
          })
        ).json(),
      );

      expect(response.status).toBe(200);
      expect(month).toBe("2026-09");
      expect(range).toEqual({
        start: "2026-09-01",
        end: "2026-09-30",
        ...monthFigures,
      });
      expect(range.netExpenses.value).toBe("99999989.99");
    });
  });

  test("counts only the range's own days", async () => {
    await withRollback(async (db) => {
      const app = createIntegrationTestApp(db, {
        auth: createTestAuthGateway(db),
      });
      const owner = await recordSeptember(db);

      const range = rangeCategorySpendingResponseSchema.parse(
        await (
          await getReport(app, {
            path: "category-spending/range",
            cookie: owner.cookie,
            query: "start=2026-09-03&end=2026-10-01",
          })
        ).json(),
      );

      expect(range.netExpenses.value).toBe("60.00");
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
