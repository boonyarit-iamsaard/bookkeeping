# TypeScript 7 readiness spike

Researched 2026-12-14 for `#517`. Scope: measure TypeScript 7 (`typescript@7.0.2`)
on `types:check` and `types:check:scripts`, test side-by-side installation next
to `typescript@5.9.3`, identify what breaks if `typescript` itself resolves to
`7.0.2`, audit all nine `tsconfig*.json` files, and propose a staged adoption
path. No migration was merged to `main`.

## Verdict

**Wait (revisit once TypeScript 7.1 reaches GA and `openapi-typescript` supports it).**

- `typescript@7.0.2` passes all eight type-check targets (`types:check` across
  all seven workspaces plus root `types:check:scripts`) with zero diagnostics
  and passes `pnpm run ci` end-to-end.
- Cold `turbo run types:check types:check:scripts --force` drops from
  **14,958 ms** to **6,574 ms** (**2.28x** faster end-to-end, ~8.4s saved;
  `apps/web` drops from **10,257 ms** to **2,587 ms**), while warm Turbo
  cache-hits are already ~0.7s and the dev loop (Vite, `tsx`, Vitest, Biome)
  is unaffected.
- `apps/server` can re-enable `"incremental": true` under 7.0.2 without the
  Hono `c.json` heap exhaustion seen in 5.9.3 (**309 ms** warm, **262.4 MB**
  peak working set).
- **Why wait instead of adopting partially now:** Maintaining dual TypeScript
  installs (`typescript@^5` + `typescript-7@npm:typescript@^7`) across eight
  `package.json` files with explicit `./node_modules/typescript-7/bin/tsc`
  invocations outweighs an ~8.4s cold check gain when TypeScript 7.1 is
  already at RC (`7.1.1-rc`).
- **Condition to switch `typescript` itself to 7.x:** TypeScript 7.1 reaches
  GA and `openapi-typescript` plus `scripts/declaration-order/find-declaration-order-violations.ts`
  move off the removed 5.x root `typescript` compiler API.

## Measured performance and memory

Measured on Windows 11 (`node v24.24.0`, `pnpm 11.28.2`, `turbo 2.11.13`), three
runs per configuration with medians reported. Cold runs deleted all
`*.tsbuildinfo` files outside `node_modules` and passed `--force` to Turbo.

### Whole-repo Turbo runs

| Metric                                            | TS 5.9.3 (11.59 GB free) | TS 7.0.2 (12.33 GB free) | Speedup   |
| ------------------------------------------------- | ------------------------ | ------------------------ | --------- |
| Cold Turbo (`--force`, no `.tsbuildinfo`)         | 14,958 ms                | 6,574 ms                 | **2.28x** |
| Warm Turbo cache-hit (unchanged tree)             | 654 ms                   | 699 ms                   | 0.94x     |
| Warm incremental (`--force`, `.tsbuildinfo` kept) | 7,824 ms                 | 5,114 ms                 | **1.53x** |

Raw runs (ms):

- **TS 5.9.3:** cold `15232, 14866, 14958`; cache-hit `675, 648, 654`; warm
  incremental `7824, 8062, 7702`.
- **TS 7.0.2:** cold `6263, 6683, 6574`; cache-hit `688, 699, 703`; warm
  incremental `5114, 5346, 4474`.

Turborepo caching (`types:check` and `types:check:scripts`) continued to record
`cache hit` after swapping the binary.

### Per-workspace cold time and peak working set

Measured by spawning the direct checker binary (`node_modules/typescript/bin/tsc`
under Node vs `@typescript/typescript-win32-x64/lib/tsc.exe`) with `--noEmit`
and polling `PeakWorkingSet64` every 15 ms across three cold runs.

| Workspace              | TS 5.9.3 time | TS 7.0.2 time | Speedup   | TS 5.9.3 peak WS | TS 7.0.2 peak WS | Delta  |
| ---------------------- | ------------- | ------------- | --------- | ---------------- | ---------------- | ------ |
| `root` (`scripts`)     | 1,517 ms      | 312 ms        | **4.86x** | 412.0 MB         | 227.8 MB         | -44.7% |
| `apps/server`          | 3,781 ms      | 1,013 ms      | **3.73x** | 668.3 MB         | 712.4 MB         | +6.6%  |
| `apps/web`             | 10,257 ms     | 2,587 ms      | **3.96x** | 1,302.5 MB       | 1,590.6 MB       | +22.1% |
| `packages/application` | 2,501 ms      | 519 ms        | **4.82x** | 488.3 MB         | 358.5 MB         | -26.6% |
| `packages/auth`        | 2,233 ms      | 513 ms        | **4.35x** | 456.0 MB         | 339.6 MB         | -25.5% |
| `packages/database`    | 1,835 ms      | 388 ms        | **4.73x** | 419.5 MB         | 274.7 MB         | -34.5% |
| `packages/domain`      | 568 ms        | 91 ms         | **6.24x** | 180.1 MB         | 64.8 MB          | -64.0% |
| `packages/seed`        | 2,545 ms      | 606 ms        | **4.20x** | 488.3 MB         | 425.1 MB         | -12.9% |

Most packages use 13%–64% less RAM under TS 7.0.2. `apps/web` peaks 22% higher
(**1,590.6 MB** vs **1,302.5 MB**) because TS 7's parallel Go type-checker checks
multiple files concurrently, so on this memory-constrained machine the local
resource rule (do not overlap heavy suites) remains appropriate.

### `apps/server` `incremental: false` workaround

With `"incremental": true` temporarily enabled in `apps/server/tsconfig.json`,
TS 7.0.2 completed cleanly with no heap exhaustion:

- Cold: exit `0`, **1,064 ms**, **716.8 MB** peak working set.
- Warm (`.tsbuildinfo` present): exit `0`, **309 ms**, **262.4 MB** peak working
  set.

## Diagnostics, CI, Stryker, and dev loop

- **Diagnostics parity:** All eight check targets exited `0` under TS 7.0.2
  with zero new or changed diagnostics.
- **Type printback:** Introducing a synthetic excess-property error in
  `packages/domain/src/result/result.ts` produced the exact same diagnostic on
  both 5.9.3 and 7.0.2 (`error TS2353: Object literal may only specify known properties, and 'value' does not exist in type '{ readonly ok: false; readonly error: E; }'.`).
- **End-to-end `pnpm run ci`:** Passed in **1m36s** with the side-by-side TS
  7.0.2 checker, including `check:declaration-order` (785 files in 355 ms),
  `apps/web` `generate:api --check`, all unit/integration/script tests, and
  both builds.
- **Stryker (`pnpm --filter @bookkeeping/domain test:mutation`):** Completed
  with the identical **100.00%** mutation score (**186** killed, **0** survived,
  **19** errors). `stryker.config.base.mjs` sets `tsconfigFile: ""` and uses
  `@stryker-mutator/vitest-runner` only, so Stryker is unaffected.
- **Dev loop (Vite, `tsx`, Vitest, Biome):** None invoke `tsc` or load
  `typescript` for type-checking, so hot reload, test execution, and linting
  have zero speedup or regression.

## Side-by-side installation mechanics

- **Package availability (2026-12-14):**
  - `typescript`: `latest` is `7.0.2`, `rc` is `7.1.1-rc` (published
    `2026-12-04`), `next` is `7.2.0-dev.20261214.1`.
  - `@typescript/native-preview`: frozen at `7.0.0-dev.20260707.2` (superseded
    by `typescript@7.0.2`).
- **Supply-chain gates (`pnpm-workspace.yaml`):** `typescript-7@npm:typescript@^7`
  (`7.0.2`) installed cleanly with zero overrides (`minimumReleaseAge: 4320`,
  `trustPolicy: no-downgrade`, `strictDepBuilds: true` all passed).
- **Binary collision note:** Installing `typescript-7@npm:typescript@^7` alongside `typescript@^5` creates a `.bin/tsc` name collision in any package where both are declared. Declaring `"typescript-7": "npm:typescript@^7"` in each workspace's `devDependencies` (per `docs/code-conventions.md` "Scripts and environment") and pointing `types:check` / `types:check:scripts` at `node ./node_modules/typescript-7/bin/tsc --noEmit` preserves workspace dependency ownership and avoids relying on `.bin/tsc` resolution order.

## Library users and lockfile audit

Overriding `typescript` to `7.0.2` via `pnpm-workspace.yaml` `overrides`
confirmed what breaks when `typescript` itself resolves to 7.x:

| Consumer                            | Lockfile relationship       | Result under `typescript@7.0.2`                                                                         |
| ----------------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------- |
| `scripts/declaration-order/...`     | Direct root `devDependency` | **Failed (exit 1):** `TypeError: Cannot read properties of undefined (reading 'Latest')`                |
| `openapi-typescript@7.13.0` (`web`) | Direct `apps/web` `devDep`  | **Failed (exit 1):** `TypeError: Cannot read properties of undefined (reading 'createKeywordTypeNode')` |
| `cosmiconfig@9.0.2` (`commitlint`)  | Optional peer `>=4.9.5`     | **Passed (exit 0):** `commitlint` loads `commitlint.config.ts` without calling TS compiler API          |
| `@babel/plugin-syntax-typescript`   | Transitive (Babel parser)   | Unaffected (uses Babel's own TS parser)                                                                 |

Cause: `typescript@7.0.2` exports only `./lib/version.cjs` at `"."` (no
`ts.ScriptTarget`, `ts.factory`, or `ts.createProgram`). TypeScript 7.1 RC
(`7.1.1-rc`) introduces split unstable/new APIs (`typescript/sync`,
`typescript/async`, `typescript/ast`), which are not yet GA.

## `tsconfig` compatibility audit

All nine `tsconfig*.json` files (`tsconfig.base.json`, root `tsconfig.json`, and
all seven workspace configs) are already compliant with TypeScript 6.0/7.0
config rules:

- `types` is explicitly set in every leaf config (`["node"]`, `[]`, or
  `["vite/client", "vite-plugin-pwa/client"]`), unaffected by TS 6/7's
  `types: []` default.
- `apps/web/tsconfig.json` maps `"@/*": ["./src/*"]` without `baseUrl` (TS 6/7
  deprecated/removed `baseUrl`).
- `target` is `"ES2022"`, `moduleResolution` is `"bundler"`, and
  `esModuleInterop` is `true` in `tsconfig.base.json`.
- Zero `tsconfig` edits are required.

## Editor and VS Code extensions assessment

Checked `.vscode/extensions.json`, `.vscode/settings.json`, `.zed/settings.json`,
and `code --list-extensions`:

- None of the repo's recommended extensions (`biomejs.biome`,
  `esbenp.prettier-vscode`) or installed TypeScript-adjacent extensions
  (`usernamehw.errorlens`, `yoavbls.pretty-ts-errors`, `bradlc.vscode-tailwindcss`,
  `vitest.explorer`, `ms-playwright.playwright`, `sonarsource.sonarlint-vscode`)
  rely on `tsserver` plugins for this codebase (`eslint.enable` is `false`).
- Switching VS Code to the TS 7 language service loses `tsserver` plugin
  loading in general, which has no known impact on this repo's setup.

## Friction ledger

| Item                                                        | Rating         | Details / Workaround                                                                            | Upstream tracking                                       |
| ----------------------------------------------------------- | -------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `openapi-typescript@7.13.0` fails under `ts@7.0.2`          | **Blocker**    | Uses `ts.factory` from root `typescript` export. Keep `typescript@^5` alongside `typescript-7`. | [TypeScript 7.0 announcement][ts70] / [TS 7.1 RC][ts71] |
| `scripts/declaration-order` fails under `ts@7.0.2`          | **Blocker**    | Uses `ts.ScriptTarget` / `ts.createProgram`. Keep `typescript@^5` or port to TS 7.1 API.        | [microsoft/typescript-go][tsgo] / [TS 7.1 RC][ts71]     |
| Workspace `.bin/tsc` collision when aliasing `typescript-7` | **Workaround** | Call `node ./node_modules/typescript-7/bin/tsc --noEmit` explicitly per workspace.              | [pnpm `node_modules` layout][pnpm-nm]                   |
| `apps/web` peak RAM +22% (1,591 MB vs 1,303 MB)             | **Cosmetic**   | Expected from parallel Go checking; still within single-run memory budget.                      | [TypeScript 7.0 announcement][ts70]                     |

## Proposed follow-up tickets

1. **Adopt `typescript-7` side-by-side for `types:check` and
   `types:check:scripts`:** Add `typescript-7@npm:typescript@^7` to root and
   each workspace's `devDependencies`, point the eight type-check scripts at
   `node ./node_modules/typescript-7/bin/tsc --noEmit`, and re-enable
   `"incremental": true` in `apps/server/tsconfig.json`.
2. **Port `scripts/declaration-order` off TS 5.x compiler API:** Rewrite
   `find-declaration-order-violations.ts` onto the TypeScript 7.1+ AST/program
   API once 7.1 reaches GA.
3. **Remove `typescript@5` once `openapi-typescript` supports TS 7.1+:** Upgrade
   `openapi-typescript` after upstream adopts TS 7.1+, then collapse
   `typescript-7` into `typescript@^7`.

## Could not be verified

- Interactive VS Code TS 7 language-service UX (go-to-definition, completions,
  rename, auto-imports, TanStack Router's generated route tree, and JSX in
  `apps/web`) requires manual testing in the editor GUI.

[ts70]: https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/
[ts71]: https://devblogs.microsoft.com/typescript/announcing-typescript-7-1-rc/
[tsgo]: https://github.com/microsoft/typescript-go
[pnpm-nm]: https://pnpm.io/npmrc#node-linker
