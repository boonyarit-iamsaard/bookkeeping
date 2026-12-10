import { QueryClient } from "@tanstack/react-query";
import { isNotFound } from "@tanstack/react-router";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { ApiProblemError } from "@/core/api/problem";
import { loadOwnedTransaction } from "./owned-transaction";

const { getTransaction } = vi.hoisted(() => ({
  getTransaction: vi.fn(),
}));

vi.mock("@/core/api/client", () => ({
  apiClient: { GET: getTransaction },
}));

beforeEach(() => {
  getTransaction.mockReset();
});

function answerWithProblem(status: number) {
  getTransaction.mockResolvedValue({
    error: { status, code: "problem", title: "Problem" },
    response: new Response(null, { status }),
  });
}

function loadError() {
  return loadOwnedTransaction(new QueryClient(), "transaction-1").then(
    () => undefined,
    (error: unknown) => error,
  );
}

describe("loadOwnedTransaction", () => {
  test("answers later reads from the cache, even after an invalidation", async () => {
    getTransaction.mockResolvedValue({
      data: { id: "transaction-1" },
      response: new Response(null, { status: 200 }),
    });
    const queryClient = new QueryClient();

    const first = await loadOwnedTransaction(queryClient, "transaction-1");
    await queryClient.invalidateQueries();
    const second = await loadOwnedTransaction(queryClient, "transaction-1");

    expect(first.id).toBe("transaction-1");
    expect(second).toBe(first);
    expect(getTransaction).toHaveBeenCalledTimes(1);
  });

  test("throws the router's not found when the API answers 404", async () => {
    answerWithProblem(404);

    expect(isNotFound(await loadError())).toBe(true);
  });

  test("rethrows any other failure without retrying", async () => {
    answerWithProblem(500);

    expect(await loadError()).toBeInstanceOf(ApiProblemError);
    expect(getTransaction).toHaveBeenCalledTimes(1);
  });
});
