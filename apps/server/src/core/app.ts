import type { Database } from "@bookkeeping/database/connection";
import { Hono } from "hono";
import { createCategoryRoutes } from "../features/categories/category.routes.js";
import { healthRoutes } from "../features/health/health.routes.js";
import { createReportRoutes } from "../features/reports/report.routes.js";
import { createRangeReportRoutes } from "../features/reports/report-range.routes.js";
import { createSignUpRoutes } from "../features/sign-up/sign-up.routes.js";
import { createTagRoutes } from "../features/tags/tag.routes.js";
import { createTransactionRoutes } from "../features/transactions/transaction.routes.js";
import { createWalletRoutes } from "../features/wallets/wallet.routes.js";
import type { AuthGateway } from "./auth/gateway.js";
import { registerAuthRoutes } from "./auth/gateway.js";
import { requireSession } from "./auth/session.js";
import { createCorsMiddleware } from "./http/cors.js";
import {
  errorBoundaryMiddleware,
  handleRequestError,
} from "./http/error-handler.js";
import { registerOpenApiDocument } from "./http/openapi.js";
import {
  createProblemResponse,
  getProblemOptionsForStatus,
} from "./http/problem-details.js";
import type { AppEnv } from "./http/request-context.js";
import { requestContextMiddleware } from "./http/request-context.js";

/** Application resources live below this namespace and require a session. */
export const APPLICATION_ROUTE_PATTERN = "/v1/*";

export interface AppOptions {
  auth: AuthGateway;
  db: Database;
  clientOrigins: readonly string[];
  signUpEnabled: boolean;
}

export function createApp({
  auth,
  db,
  clientOrigins,
  signUpEnabled,
}: AppOptions): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  app.use("*", requestContextMiddleware);
  app.use("*", errorBoundaryMiddleware);
  app.use("*", createCorsMiddleware(clientOrigins));
  app.notFound((c) =>
    createProblemResponse(c, getProblemOptionsForStatus(404)),
  );
  app.onError(handleRequestError);

  app.route("/", healthRoutes);
  app.route("/", createSignUpRoutes({ signUpEnabled }));
  registerAuthRoutes(app, auth);
  app.use(APPLICATION_ROUTE_PATTERN, requireSession(auth));
  app.route("/v1", createWalletRoutes(db));
  app.route("/v1", createCategoryRoutes(db));
  app.route("/v1", createTagRoutes(db));
  app.route("/v1", createTransactionRoutes(db));
  app.route("/v1", createReportRoutes(db));
  app.route("/v1", createRangeReportRoutes(db));
  registerOpenApiDocument(app);

  return app;
}
