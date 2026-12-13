import {
  getDailyBreakdown,
  getDateRangeSummary,
  getRangeCategorySpending,
} from "@bookkeeping/application/transactions/reports";
import type { Database } from "@bookkeeping/database/connection";
import type {
  DailyBreakdown,
  DateRangeSummary,
  RangeCategorySpending,
} from "@bookkeeping/domain/transactions";
import { Hono } from "hono";
import { describeResponse, describeRoute } from "hono-openapi";
import * as z from "zod";
import type { AuthenticatedEnv } from "../../core/auth/session.js";
import {
  describeProblem,
  describeProblemResponse,
} from "../../core/http/openapi.js";
import type { problemDetailsSchema } from "../../core/http/problem-details.js";
import { getProblemOptionsForStatus } from "../../core/http/problem-details.js";
import type { QueryValidatedInput } from "../../core/http/request-validation.js";
import { createQueryMiddleware } from "../../core/http/request-validation.js";
import {
  categorySpendingFiguresShape,
  dailyReportResponseSchema,
  monthlyReportQuerySchema,
  presentCategorySpendingFigures,
  presentDailyReport,
  presentReportFigures,
  reportDateSchema,
  reportFiguresShape,
} from "./report.routes.js";

// Lexical order of YYYY-MM-DD strings is calendar order.
export const dateRangeQuerySchema = z
  .strictObject({ start: reportDateSchema, end: reportDateSchema })
  .refine(({ start, end }) => start <= end);

const dateRangeQueryMiddleware = createQueryMiddleware(dateRangeQuerySchema);

const monthQueryMiddleware = createQueryMiddleware(monthlyReportQuerySchema);

const rangeBoundsShape = { start: z.iso.date(), end: z.iso.date() };

export const rangeReportResponseSchema = z
  .object({ ...rangeBoundsShape, ...reportFiguresShape })
  .meta({ id: "RangeReport" });

export type RangeReportResponse = z.infer<typeof rangeReportResponseSchema>;

export function presentRangeReport(
  summary: Readonly<DateRangeSummary>,
): RangeReportResponse {
  return {
    start: summary.start,
    end: summary.end,
    ...presentReportFigures(summary),
  };
}

export const rangeCategorySpendingResponseSchema = z
  .object({ ...rangeBoundsShape, ...categorySpendingFiguresShape })
  .meta({ id: "RangeCategorySpending" });

export type RangeCategorySpendingResponse = z.infer<
  typeof rangeCategorySpendingResponseSchema
>;

export function presentRangeCategorySpending(
  spending: Readonly<RangeCategorySpending>,
): RangeCategorySpendingResponse {
  return {
    start: spending.start,
    end: spending.end,
    ...presentCategorySpendingFigures(spending),
  };
}

export const dailyBreakdownResponseSchema = z
  .object({
    month: z.string().regex(/^\d{4}-\d{2}$/),
    days: z.array(dailyReportResponseSchema),
  })
  .meta({ id: "DailyBreakdown" });

export type DailyBreakdownResponse = z.infer<
  typeof dailyBreakdownResponseSchema
>;

export function presentDailyBreakdown(
  breakdown: Readonly<DailyBreakdown>,
): DailyBreakdownResponse {
  return {
    month: breakdown.month,
    days: breakdown.days.map(presentDailyReport),
  };
}

const RANGE_REPORT_PATH = "/reports/range";
const RANGE_CATEGORY_SPENDING_PATH = "/reports/category-spending/range";
const DAILY_BREAKDOWN_PATH = "/reports/days";

const RANGE_RULE =
  "A missing, malformed or impossible date, or a start after the end, is a " +
  "bad request.";

/** Reports over an inclusive range of Bangkok dates, and a month day by day. */
export function createRangeReportRoutes(db: Database) {
  return new Hono<AuthenticatedEnv>()
    .get(
      RANGE_REPORT_PATH,
      describeRoute({
        operationId: "getRangeReport",
        summary: "Get a date-range report",
        description:
          "The signed-in owner's server-calculated totals for an inclusive " +
          "range of Bangkok calendar dates, `start` through `end` in " +
          "YYYY-MM-DD form, with the same figures and rules as the monthly " +
          "and daily reports: income, gross expenses, refunds, net expenses, " +
          "and net as exact Money objects beside the number of counted " +
          "transactions. A range may span months. A refund counts on its own " +
          "transaction date, while transfers and opening balances never " +
          "count. A range with no counted transactions reports every amount " +
          "as zero with a transaction count of zero; aggregates stay exact " +
          `beyond JavaScript's safe integers. ${RANGE_RULE}`,
        tags: ["Reports"],
        responses: {
          400: describeProblemResponse(400),
          401: describeProblemResponse(401),
        },
      }),
      dateRangeQueryMiddleware,
      describeResponse<
        AuthenticatedEnv,
        typeof RANGE_REPORT_PATH,
        QueryValidatedInput<typeof dateRangeQuerySchema>,
        {
          200: typeof rangeReportResponseSchema;
          400: typeof problemDetailsSchema;
        }
      >(
        async (c) => {
          const summary = await getDateRangeSummary(db, {
            ownerId: c.get("session").user.id,
            ...c.req.valid("query"),
          });
          return c.json(presentRangeReport(summary), 200);
        },
        {
          200: {
            description: "The owner's report for the date range",
            content: {
              "application/json": { vSchema: rangeReportResponseSchema },
            },
          },
          400: describeProblem(getProblemOptionsForStatus(400)),
        },
      ),
    )
    .get(
      RANGE_CATEGORY_SPENDING_PATH,
      describeRoute({
        operationId: "getRangeCategorySpending",
        summary: "Get a date range's spending by category",
        description:
          "The signed-in owner's Category spending for an inclusive range of " +
          "Bangkok calendar dates, `start` through `end` in YYYY-MM-DD form, " +
          "with the same rules and shape as the month's Category spending: " +
          "expenses dated in the range less refunds dated in the range, each " +
          "counted under its expense's current category and rolled up to the " +
          "parent, summing to netExpenses, the date-range report's Net " +
          `expenses for the same range. ${RANGE_RULE}`,
        tags: ["Reports"],
        responses: {
          400: describeProblemResponse(400),
          401: describeProblemResponse(401),
        },
      }),
      dateRangeQueryMiddleware,
      describeResponse<
        AuthenticatedEnv,
        typeof RANGE_CATEGORY_SPENDING_PATH,
        QueryValidatedInput<typeof dateRangeQuerySchema>,
        {
          200: typeof rangeCategorySpendingResponseSchema;
          400: typeof problemDetailsSchema;
        }
      >(
        async (c) => {
          const spending = await getRangeCategorySpending(db, {
            ownerId: c.get("session").user.id,
            ...c.req.valid("query"),
          });
          return c.json(presentRangeCategorySpending(spending), 200);
        },
        {
          200: {
            description: "The owner's spending by parent category",
            content: {
              "application/json": {
                vSchema: rangeCategorySpendingResponseSchema,
              },
            },
          },
          400: describeProblem(getProblemOptionsForStatus(400)),
        },
      ),
    )
    .get(
      DAILY_BREAKDOWN_PATH,
      describeRoute({
        operationId: "getDailyBreakdown",
        summary: "Get a month's figures day by day",
        description:
          "The signed-in owner's daily report for every day of one month in " +
          "YYYY-MM form, oldest first, in one response. Each day follows the " +
          "daily report's rules, a day with no counted transactions reports " +
          "zeros, and the days' figures sum to the monthly report's. A " +
          "malformed or impossible month is a bad request.",
        tags: ["Reports"],
        responses: {
          400: describeProblemResponse(400),
          401: describeProblemResponse(401),
        },
      }),
      monthQueryMiddleware,
      describeResponse<
        AuthenticatedEnv,
        typeof DAILY_BREAKDOWN_PATH,
        QueryValidatedInput<typeof monthlyReportQuerySchema>,
        {
          200: typeof dailyBreakdownResponseSchema;
          400: typeof problemDetailsSchema;
        }
      >(
        async (c) => {
          const breakdown = await getDailyBreakdown(db, {
            ownerId: c.get("session").user.id,
            month: c.req.valid("query").month,
          });
          return c.json(presentDailyBreakdown(breakdown), 200);
        },
        {
          200: {
            description: "The owner's figures for each day of the month",
            content: {
              "application/json": { vSchema: dailyBreakdownResponseSchema },
            },
          },
          400: describeProblem(getProblemOptionsForStatus(400)),
        },
      ),
    );
}
