import { randomBytes, randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";

import { z } from "zod";

// The local server's project, not the Cloud key in sonar-project.properties.
export const LOCAL_PROJECT_KEY = "bookkeeping";
// Named, because a fresh server defaults to the much smaller "Sonar way core".
const QUALITY_PROFILE = "Sonar way comprehensive";
const ANALYZED_LANGUAGES = [
  "cloudformation",
  "css",
  "docker",
  "js",
  "json",
  "secrets",
  "text",
  "ts",
  "web",
  "yaml",
];
const DEFAULT_LOGIN = "admin";
const DEFAULT_PASSWORD = "admin";

const statusSchema = z.object({ status: z.string() });
const tokenSchema = z.object({ token: z.string().min(1) });
const sonarErrorsSchema = z.object({
  errors: z.array(z.object({ msg: z.string() })),
});

async function readSonarError(response: Response): Promise<string | undefined> {
  try {
    const parsed = sonarErrorsSchema.safeParse(await response.json());
    if (!parsed.success || parsed.data.errors.length === 0) {
      return undefined;
    }
    return parsed.data.errors.map((entry) => entry.msg).join("; ");
  } catch {
    return undefined;
  }
}

interface RequestOptions {
  method?: "POST";
  body?: URLSearchParams;
}

export interface SonarServer {
  url: string;
  request: (
    path: string,
    options?: Readonly<RequestOptions>,
  ) => Promise<unknown>;
}

/** A client for `url`; without a password it reads only public projects. */
export function createSonarServer(url: string, password?: string): SonarServer {
  const credentials = Buffer.from(`${DEFAULT_LOGIN}:${password}`).toString(
    "base64",
  );
  const headers: Record<string, string> =
    password === undefined ? {} : { authorization: `Basic ${credentials}` };
  return {
    url,
    async request(path, options = {}) {
      const response = await fetch(`${url}/api/${path}`, {
        ...options,
        headers,
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) {
        const detail = await readSonarError(response);
        throw new Error(
          detail
            ? `SonarQube ${path} failed (HTTP ${response.status}): ${detail}`
            : `SonarQube ${path} failed (HTTP ${response.status}).`,
        );
      }
      return response.status === 204 ? undefined : response.json();
    },
  };
}

async function waitForServer(url: string): Promise<void> {
  console.log("Waiting for SonarQube to start...");
  for (let attempt = 0; attempt < 150; attempt++) {
    try {
      const response = await fetch(`${url}/api/system/status`, {
        signal: AbortSignal.timeout(5_000),
      });
      if (
        response.ok &&
        statusSchema.parse(await response.json()).status === "UP"
      ) {
        return;
      }
    } catch {
      // The web process may not be listening during startup.
    }
    await setTimeout(2_000);
  }
  throw new Error("SonarQube did not start within five minutes.");
}

export interface ProvisionedServer {
  server: SonarServer;
  /** The generated admin password, for signing in to a kept dashboard. */
  password: string;
  /** A project analysis token for the scanner. */
  token: string;
}

/**
 * Waits for a fresh server, replaces its default admin password, and creates
 * the project with its quality profile and an analysis token. Nothing is
 * saved, because the server is removed after the scan.
 */
export async function provisionServer(url: string): Promise<ProvisionedServer> {
  await waitForServer(url);
  const password = `Local_9aA_${randomBytes(24).toString("hex")}`;
  await createSonarServer(url, DEFAULT_PASSWORD).request(
    "users/change_password",
    {
      method: "POST",
      body: new URLSearchParams({
        login: DEFAULT_LOGIN,
        previousPassword: DEFAULT_PASSWORD,
        password,
      }),
    },
  );
  const server = createSonarServer(url, password);
  await server.request("projects/create", {
    method: "POST",
    body: new URLSearchParams({
      project: LOCAL_PROJECT_KEY,
      name: "Bookkeeping",
      mainBranch: "main",
      visibility: "private",
    }),
  });
  await Promise.all(
    ANALYZED_LANGUAGES.map((language) =>
      server.request("qualityprofiles/add_project", {
        method: "POST",
        body: new URLSearchParams({
          project: LOCAL_PROJECT_KEY,
          language,
          qualityProfile: QUALITY_PROFILE,
        }),
      }),
    ),
  );
  const { token } = tokenSchema.parse(
    await server.request("user_tokens/generate", {
      method: "POST",
      body: new URLSearchParams({
        name: `bookkeeping-scan-${randomUUID()}`,
        type: "PROJECT_ANALYSIS_TOKEN",
        projectKey: LOCAL_PROJECT_KEY,
      }),
    }),
  );
  return { server, password, token };
}
