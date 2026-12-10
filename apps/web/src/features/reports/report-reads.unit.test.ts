import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { preloadReports } from "./report-reads";

const { getReport } = vi.hoisted(() => ({
  getReport: vi.fn(),
}));

vi.mock("@/core/api/client", () => ({
  apiClient: { GET: getReport },
}));

beforeEach(() => {
  getReport.mockReset();
  getReport.mockImplementation(async () => ({
    data: {},
    response: new Response(null, { status: 200 }),
  }));
});

describe("preloadReports", () => {
  test("reads every report once and answers the next visit from the cache", async () => {
    const queryClient = new QueryClient();
    const visit = {
      queryClient,
      search: { month: "2026-12", asOf: "2026-12-10" },
      today: "2026-12-10",
    } as const;

    await preloadReports(visit);
    const paths = new Set(getReport.mock.calls.map(([path]) => path));
    const reads = getReport.mock.calls.length;
    await preloadReports(visit);

    expect(paths).toEqual(
      new Set([
        "/v1/reports/monthly",
        "/v1/reports/category-spending",
        "/v1/reports/closing-balances",
        "/v1/wallets",
      ]),
    );
    expect(getReport).toHaveBeenCalledTimes(reads);
  });

  test("reads nothing for an invalid month", async () => {
    await preloadReports({
      queryClient: new QueryClient(),
      search: { month: "not-a-month", asOf: undefined },
      today: "2026-12-10",
    });

    expect(getReport).not.toHaveBeenCalled();
  });
});
