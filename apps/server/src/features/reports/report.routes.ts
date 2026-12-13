import {
  getCategorySpending,
  getClosingBalances,
  getDailySummary,
  getMonthlySummary,
} from "@bookkeeping/application/transactions/reports";
import type { Database } from "@bookkeeping/database/connection";
import {
  isReportMonth,
  parseCalendarDate,
  REPORT_MONTH_PATTERN,
} from "@bookkeeping/domain/dates";
import type {
  CategorySpending,
  CategorySpendingFigures,
  ClosingBalances,
  DailySummary,
  MonthlySummary,
  RangeSummary,
} from "@bookkeeping/domain/transactions";
import { Hono } from "hono";
import { describeResponse, describeRoute } from "hono-openapi";
import * as z from "zod";
import type { AuthenticatedEnv } from "../../core/auth/session.js";
import { moneySchema, presentMoney } from "../../core/http/money.js";
import {
  describeProblem,
  describeProblemResponse,
} from "../../core/http/openapi.js";
import type { problemDetailsSchema } from "../../core/http/problem-details.js";
import { getProblemOptionsForStatus } from "../../core/http/problem-details.js";
import type { QueryValidatedInput } from "../../core/http/request-validation.js";
import { createQueryMiddleware } from "../../core/http/request-validation.js";
import { answerRead } from "../../core/http/resource-answers.js";

/** The figures a month, a day and a date range report alike. */
export const reportFiguresShape = {
  income: moneySchema,
  grossExpenses: moneySchema,
  refunds: moneySchema,
  netExpenses: moneySchema,
  net: moneySchema,
  transactionCount: z.number().int().nonnegative(),
};

export const monthlyReportResponseSchema = z
  .object({
    month: z.string().regex(/^\d{4}-\d{2}$/),
    ...reportFiguresShape,
  })
  .meta({ id: "MonthlyReport" });

export type MonthlyReportResponse = z.infer<typeof monthlyReportResponseSchema>;

/** The date grammar of a daily report: YYYY-MM-DD, with real dates checked by `parseCalendarDate`. */
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const monthlyReportQuerySchema = z.strictObject({
  // The pattern stays so the published schema still documents the grammar;
  // `isReportMonth` is the authority.
  month: z.string().regex(REPORT_MONTH_PATTERN).refine(isReportMonth),
});

const monthlyReportQueryMiddleware = createQueryMiddleware(
  monthlyReportQuerySchema,
);

/** A real Bangkok calendar date in YYYY-MM-DD form, as every report query takes it. */
export const reportDateSchema = z
  .string()
  .regex(DATE_PATTERN)
  .refine((value) => value >= "0001-01-01" && parseCalendarDate(value).ok);

export const dailyReportQuerySchema = z.strictObject({
  date: reportDateSchema,
});

const dailyReportQueryMiddleware = createQueryMiddleware(
  dailyReportQuerySchema,
);

export const closingBalancesQuerySchema = monthlyReportQuerySchema.extend({
  walletId: z.uuid().optional(),
});

const closingBalancesQueryMiddleware = createQueryMiddleware(
  closingBalancesQuerySchema,
);

export function presentThb(amountInMinorUnits: bigint) {
  return presentMoney({ amountInMinorUnits, currency: "THB" });
}

export function presentReportFigures(summary: Readonly<RangeSummary>) {
  // The schema constrains every transaction to THB, so the totals carry it.
  return {
    income: presentThb(summary.income),
    grossExpenses: presentThb(summary.grossExpenses),
    refunds: presentThb(summary.refunds),
    netExpenses: presentThb(summary.netExpenses),
    net: presentThb(summary.net),
    transactionCount: summary.transactionCount,
  };
}

export function presentMonthlyReport(
  summary: Readonly<MonthlySummary>,
): MonthlyReportResponse {
  return { month: summary.month, ...presentReportFigures(summary) };
}

export const dailyReportResponseSchema = z
  .object({ date: z.iso.date(), ...reportFiguresShape })
  .meta({ id: "DailyReport" });

export type DailyReportResponse = z.infer<typeof dailyReportResponseSchema>;

export function presentDailyReport(
  summary: Readonly<DailySummary>,
): DailyReportResponse {
  return { date: summary.date, ...presentReportFigures(summary) };
}

/** What Category spending reports for a month and for a date range alike. */
export const categorySpendingFiguresShape = {
  netExpenses: moneySchema,
  shareBase: moneySchema,
  parents: z.array(
    z
      .object({
        id: z.uuid(),
        name: z.string(),
        sortOrder: z.number().int(),
        isUncategorized: z.boolean(),
        spending: moneySchema,
        directSpending: moneySchema,
        children: z.array(
          z
            .object({
              id: z.uuid(),
              name: z.string(),
              sortOrder: z.number().int(),
              spending: moneySchema,
            })
            .meta({ id: "ChildCategorySpending" }),
        ),
      })
      .meta({ id: "ParentCategorySpending" }),
  ),
};

export const categorySpendingResponseSchema = z
  .object({
    month: z.string().regex(/^\d{4}-\d{2}$/),
    ...categorySpendingFiguresShape,
  })
  .meta({ id: "CategorySpending" });

export type CategorySpendingResponse = z.infer<
  typeof categorySpendingResponseSchema
>;

export function presentCategorySpendingFigures(
  spending: Readonly<CategorySpendingFigures>,
) {
  // The schema constrains every transaction to THB, so the totals carry it.
  return {
    netExpenses: presentThb(spending.netExpenses),
    shareBase: presentThb(spending.shareBase),
    parents: spending.parents.map((parent) => ({
      id: parent.id,
      name: parent.name,
      sortOrder: parent.sortOrder,
      isUncategorized: parent.isUncategorized,
      spending: presentThb(parent.spending),
      directSpending: presentThb(parent.directSpending),
      children: parent.children.map((child) => ({
        id: child.id,
        name: child.name,
        sortOrder: child.sortOrder,
        spending: presentThb(child.spending),
      })),
    })),
  };
}

export function presentCategorySpending(
  spending: Readonly<CategorySpending>,
): CategorySpendingResponse {
  return {
    month: spending.month,
    ...presentCategorySpendingFigures(spending),
  };
}

export const closingBalancesResponseSchema = z
  .object({
    month: z.string().regex(/^\d{4}-\d{2}$/),
    entries: z.array(
      z
        .object({
          date: z.iso.date(),
          total: moneySchema.nullable(),
          wallet: moneySchema.nullable().optional(),
        })
        .meta({ id: "ClosingBalanceEntry" }),
    ),
  })
  .meta({ id: "ClosingBalances" });

export type ClosingBalancesResponse = z.infer<
  typeof closingBalancesResponseSchema
>;

export function presentClosingBalances(
  balances: Readonly<ClosingBalances>,
): ClosingBalancesResponse {
  // The schema constrains every wallet to THB, so the totals carry it.
  return {
    month: balances.month,
    entries: balances.entries.map(({ date, total, wallet }) => ({
      date,
      total: total === null ? null : presentThb(total),
      ...(wallet === undefined
        ? {}
        : { wallet: wallet === null ? null : presentThb(wallet) }),
    })),
  };
}

const MONTHLY_REPORT_PATH = "/reports/monthly";
const DAILY_REPORT_PATH = "/reports/daily";
const CATEGORY_SPENDING_PATH = "/reports/category-spending";
const CLOSING_BALANCES_PATH = "/reports/closing-balances";

export function createReportRoutes(db: Database) {
  return new Hono<AuthenticatedEnv>()
    .get(
      MONTHLY_REPORT_PATH,
      describeRoute({
        operationId: "getMonthlyReport",
        summary: "Get a monthly report",
        description:
          "The signed-in owner's server-calculated totals for one month in " +
          "YYYY-MM form: income, gross expenses, refunds, net expenses, and " +
          "net as exact Money objects beside the number of counted " +
          "transactions. Totals follow Bangkok calendar dates, so a refund " +
          "counts in the month of its own transaction date, while transfers " +
          "and opening balances never count. A month with no counted " +
          "transactions reports every amount as zero with a transaction " +
          "count of zero; aggregates stay exact beyond JavaScript's safe " +
          "integers. A malformed or impossible month is a bad request.",
        tags: ["Reports"],
        responses: {
          400: describeProblemResponse(400),
          401: describeProblemResponse(401),
        },
      }),
      monthlyReportQueryMiddleware,
      describeResponse<
        AuthenticatedEnv,
        typeof MONTHLY_REPORT_PATH,
        QueryValidatedInput<typeof monthlyReportQuerySchema>,
        {
          200: typeof monthlyReportResponseSchema;
          400: typeof problemDetailsSchema;
        }
      >(
        async (c) => {
          const summary = await getMonthlySummary(db, {
            ownerId: c.get("session").user.id,
            month: c.req.valid("query").month,
          });
          return c.json(presentMonthlyReport(summary), 200);
        },
        {
          200: {
            description: "The owner's monthly report",
            content: {
              "application/json": { vSchema: monthlyReportResponseSchema },
            },
          },
          400: describeProblem(getProblemOptionsForStatus(400)),
        },
      ),
    )
    .get(
      DAILY_REPORT_PATH,
      describeRoute({
        operationId: "getDailyReport",
        summary: "Get a daily report",
        description:
          "The signed-in owner's server-calculated totals for one Bangkok " +
          "calendar date in YYYY-MM-DD form, with the same figures and rules " +
          "as the monthly report: income, gross expenses, refunds, net " +
          "expenses, and net as exact Money objects beside the number of " +
          "counted transactions. A refund counts on its own transaction " +
          "date, while transfers and opening balances never count. A day " +
          "with no counted transactions reports every amount as zero with a " +
          "transaction count of zero. A missing, malformed or impossible " +
          "date is a bad request.",
        tags: ["Reports"],
        responses: {
          400: describeProblemResponse(400),
          401: describeProblemResponse(401),
        },
      }),
      dailyReportQueryMiddleware,
      describeResponse<
        AuthenticatedEnv,
        typeof DAILY_REPORT_PATH,
        QueryValidatedInput<typeof dailyReportQuerySchema>,
        {
          200: typeof dailyReportResponseSchema;
          400: typeof problemDetailsSchema;
        }
      >(
        async (c) => {
          const summary = await getDailySummary(db, {
            ownerId: c.get("session").user.id,
            date: c.req.valid("query").date,
          });
          return c.json(presentDailyReport(summary), 200);
        },
        {
          200: {
            description: "The owner's daily report",
            content: {
              "application/json": { vSchema: dailyReportResponseSchema },
            },
          },
          400: describeProblem(getProblemOptionsForStatus(400)),
        },
      ),
    )
    .get(
      CATEGORY_SPENDING_PATH,
      describeRoute({
        operationId: "getCategorySpending",
        summary: "Get a month's spending by category",
        description:
          "The signed-in owner's Category spending for one month in YYYY-MM " +
          "form, per expense parent category: expenses dated in the month " +
          "less refunds dated in the month, each counted under its expense's " +
          "current category and rolled up to the parent. Debt payments count " +
          "like any other category. Only parents with activity in the month " +
          "appear, in category order with Uncategorized last, and their " +
          "signed amounts sum to netExpenses, the monthly report's Net " +
          "expenses for the same month. Each parent carries the amount filed " +
          "directly on it and its children with activity, in category order; " +
          "the two add up to the parent. Any amount is negative when a " +
          "refund dated in the month outweighs that month's expenses. A " +
          "malformed or impossible month is a bad request.",
        tags: ["Reports"],
        responses: {
          400: describeProblemResponse(400),
          401: describeProblemResponse(401),
        },
      }),
      monthlyReportQueryMiddleware,
      describeResponse<
        AuthenticatedEnv,
        typeof CATEGORY_SPENDING_PATH,
        QueryValidatedInput<typeof monthlyReportQuerySchema>,
        {
          200: typeof categorySpendingResponseSchema;
          400: typeof problemDetailsSchema;
        }
      >(
        async (c) => {
          const spending = await getCategorySpending(db, {
            ownerId: c.get("session").user.id,
            month: c.req.valid("query").month,
          });
          return c.json(presentCategorySpending(spending), 200);
        },
        {
          200: {
            description: "The owner's spending by parent category",
            content: {
              "application/json": { vSchema: categorySpendingResponseSchema },
            },
          },
          400: describeProblem(getProblemOptionsForStatus(400)),
        },
      ),
    )
    .get(
      CLOSING_BALANCES_PATH,
      describeRoute({
        operationId: "getClosingBalances",
        summary: "Get a month's daily closing balances",
        description:
          "The signed-in owner's total Closing balance for each day of one " +
          "month in YYYY-MM form, from its first day through its last day or " +
          "today in Bangkok, whichever is earlier, oldest first. A day's " +
          "total sums every wallet opened by that date, archived ones " +
          "included: its opening balance plus every current transaction " +
          "dated on or before it, so transfers between wallets leave it " +
          "unchanged and recording time plays no part. A day before every " +
          "wallet's opening date has a null total, and a future month has " +
          "no entries. With an optional `walletId`, each entry also carries " +
          "that wallet's Closing balance, archived wallets included, null " +
          "before its opening date. A malformed or impossible month, or a " +
          "malformed wallet id, is a bad request; a wallet the owner does " +
          "not hold is not found.",
        tags: ["Reports"],
        responses: {
          400: describeProblemResponse(400),
          401: describeProblemResponse(401),
          404: describeProblemResponse(404),
        },
      }),
      closingBalancesQueryMiddleware,
      describeResponse<
        AuthenticatedEnv,
        typeof CLOSING_BALANCES_PATH,
        QueryValidatedInput<typeof closingBalancesQuerySchema>,
        {
          200: typeof closingBalancesResponseSchema;
          400: typeof problemDetailsSchema;
          404: typeof problemDetailsSchema;
        }
      >(
        async (c) => {
          const query = c.req.valid("query");
          const balances = await getClosingBalances(db, {
            ownerId: c.get("session").user.id,
            month: query.month,
            walletId: query.walletId,
          });
          return answerRead(c, {
            value: balances,
            present: presentClosingBalances,
          });
        },
        {
          200: {
            description: "The owner's total Closing balance for each day",
            content: {
              "application/json": { vSchema: closingBalancesResponseSchema },
            },
          },
          400: describeProblem(getProblemOptionsForStatus(400)),
          404: describeProblem(getProblemOptionsForStatus(404)),
        },
      ),
    );
}
