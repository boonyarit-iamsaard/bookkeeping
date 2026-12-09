import { afterEach, describe, expect, test, vi } from "vitest";
import { createDatabase } from "./connection";

describe("createDatabase", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  // pg emits "error" on the pool when an idle client loses its connection, as
  // when the database restarts; an unhandled "error" event exits the process.
  test("survives an idle client losing its connection", async () => {
    const logError = vi.spyOn(console, "error").mockImplementation(() => {});
    const { pool, close } = createDatabase(
      "postgresql://postgres:password@localhost:5432/bookkeeping",
    );
    const lost = new Error(
      "terminating connection due to administrator command",
    );

    expect(() => pool.emit("error", lost)).not.toThrow();
    expect(logError).toHaveBeenCalledWith("Idle database client failed", lost);

    await close();
  });
});
