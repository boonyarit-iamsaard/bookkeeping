import { afterEach, describe, expect, test, vi } from "vitest";
import { createSonarServer, provisionServer } from "./server";

describe("createSonarServer", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("includes SonarQube error messages when a request fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json(
          {
            errors: [
              {
                msg: "Quality Profile for language 'ts' and name 'Sonar way comprehensive' does not exist",
              },
            ],
          },
          { status: 404 },
        ),
      ),
    );

    const server = createSonarServer("http://127.0.0.1:9000", "secret");
    await expect(
      server.request("qualityprofiles/add_project", { method: "POST" }),
    ).rejects.toThrow(
      "SonarQube qualityprofiles/add_project failed (HTTP 404): Quality Profile for language 'ts' and name 'Sonar way comprehensive' does not exist",
    );
  });

  test("falls back to status-only error when response body has no JSON errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("Not found", { status: 404 })),
    );

    const server = createSonarServer("http://127.0.0.1:9000", "secret");
    await expect(server.request("projects/create")).rejects.toThrow(
      "SonarQube projects/create failed (HTTP 404).",
    );
  });
});

describe("provisionServer", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("provisions the project and token without selecting a removed quality profile", async () => {
    const requestedPaths: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        const path = new URL(String(input)).pathname.replace(/^\/api\//, "");
        requestedPaths.push(path);
        if (path === "system/status") {
          return Response.json({ status: "UP" });
        }
        if (path === "user_tokens/generate") {
          return Response.json({ token: "squ_test_token" });
        }
        return new Response(null, { status: 204 });
      }),
    );

    const provisioned = await provisionServer("http://127.0.0.1:9000");

    expect(provisioned.token).toBe("squ_test_token");
    expect(requestedPaths).toEqual([
      "system/status",
      "users/change_password",
      "projects/create",
      "user_tokens/generate",
    ]);
  });
});
