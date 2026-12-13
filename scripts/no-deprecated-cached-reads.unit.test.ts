import { execFile } from "node:child_process";
import { cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { expect, it } from "vitest";

const execFileAsync = promisify(execFile);
const repository = fileURLToPath(new URL("../", import.meta.url));
const biome = join(repository, "node_modules/@biomejs/biome/bin/biome");

async function lintFixture(files: ReadonlyMap<string, string>) {
  const fixture = await mkdtemp(join(tmpdir(), "bookkeeping-grit-"));
  try {
    await cp(join(repository, "biome.json"), join(fixture, "biome.json"));
    await cp(
      join(repository, "biome-plugins"),
      join(fixture, "biome-plugins"),
      { recursive: true },
    );
    for (const [path, source] of files) {
      await mkdir(dirname(join(fixture, path)), { recursive: true });
      await writeFile(join(fixture, path), source);
    }
    const { stdout, stderr } = await execFileAsync(
      process.execPath,
      [biome, "lint", "--colors=off", "--max-diagnostics=none", "."],
      { cwd: fixture },
    ).then(
      (result) => result,
      (error: { stdout: string; stderr: string }) => error,
    );
    // Biome prints Windows paths with backslashes.
    return (stdout + stderr).replaceAll("\\", "/");
  } finally {
    await rm(fixture, { recursive: true, force: true });
  }
}

const feature = "apps/web/src/features/wallets";

const reported = new Map([
  ...[
    "ensureQueryData",
    "fetchQuery",
    "prefetchQuery",
    "ensureInfiniteQueryData",
    "fetchInfiniteQuery",
    "prefetchInfiniteQuery",
  ].map(
    (method) =>
      [
        `${feature}/${method}.ts`,
        `queryClient.${method}({ ...options, staleTime: "static" });\n`,
      ] as const,
  ),
  [`${feature}/in-a.unit.test.ts`, "queryClient.fetchQuery(options);\n"],
  [`${feature}/optional.ts`, "queryClient?.fetchQuery(options);\n"],
  [`${feature}/bracket.ts`, 'queryClient["fetchQuery"](options);\n'],
  [`${feature}/split-deprecated.ts`, "queryClient\n  .fetchQuery(options);\n"],
  [`${feature}/variable.ts`, "queryClient.query(options);\n"],
  [`${feature}/missing.ts`, "queryClient.query({ ...options });\n"],
  [
    `${feature}/infinite-missing.ts`,
    "queryClient.infiniteQuery({ ...options });\n",
  ],
  [
    `${feature}/other-value.ts`,
    "queryClient.query({ ...options, staleTime: 0 });\n",
  ],
  [
    `${feature}/before-spread.ts`,
    'queryClient.query({ staleTime: "static", ...options });\n',
  ],
  [
    `${feature}/split-query.ts`,
    "queryClient\n  .query({ ...options, staleTime: 0 });\n",
  ],
]);

const accepted = new Map([
  [
    `${feature}/static.ts`,
    'queryClient.query({ ...options, staleTime: "static" });\n',
  ],
  [
    `${feature}/infinite-static.ts`,
    'queryClient.infiniteQuery({ ...options, staleTime: "static" });\n',
  ],
  [
    `${feature}/multiline.ts`,
    'queryClient.query({\n  ...options,\n  staleTime: "static",\n});\n',
  ],
  [
    `${feature}/suppressed.ts`,
    "// biome-ignore lint/plugin: this read bypasses the cache\nqueryClient.query({ ...options, staleTime: 0 });\n",
  ],
  ["apps/server/src/core/pool.ts", 'pool.query("SELECT 1");\n'],
]);

it("reports deprecated cached reads and reads without a static stale time", async () => {
  const report = await lintFixture(new Map([...reported, ...accepted]));

  for (const path of reported.keys()) {
    // Other rules report some of these lines too.
    expect(report, report).toMatch(new RegExp(`${path}:1:\\d+ plugin`));
  }
  for (const path of accepted.keys()) {
    expect(report, report).not.toContain(path);
  }
  expect(report).toContain("queryClient.query or infiniteQuery");
}, 30_000);

it("reports useStore from TanStack Form and allows useSelector", async () => {
  const report = await lintFixture(
    new Map([
      [
        `${feature}/store.ts`,
        'import { useStore } from "@tanstack/react-form";\nexport const a = useStore;\n',
      ],
      [
        `${feature}/selector.ts`,
        'import { useSelector } from "@tanstack/react-form";\nexport const b = useSelector;\n',
      ],
      [`${feature}/namespace.ts`, 'import * as c from "./c";\nexport { c };\n'],
    ]),
  );

  expect(report, report).toContain("store.ts:1:");
  expect(report).toContain("Use useSelector");
  expect(report).not.toContain("selector.ts");
  expect(report, report).toContain("namespace.ts:1:");
}, 30_000);
