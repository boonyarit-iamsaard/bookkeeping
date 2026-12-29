# Bookkeeping agent instructions

## Agent skills

### Local resource limits

This machine runs out of memory before CPU. About 15–20 GB of its 23.7 GB is
already in use, and every container shares Docker Desktop's VM, capped at
4 GB. Overlapping runs have exhausted memory and nearly crashed the machine.
Two rules follow:

- A local Sonar scan (`pnpm sonar:scan`) runs alone, never alongside any test
  suite, e2e, build, mutation run, or another scan: it alone nearly fills both
  the host and the VM.
- The test suites with integration tests (`pnpm test`, `pnpm test:coverage`,
  or a workspace suite that uses PostgreSQL), e2e (`test:e2e`, `ci:e2e`), and
  Docker image builds (`stack:build`, `stack:start`) each add 2–4 GB on the
  host, so never run two at once, nor two copies of one.

Everything else may run in parallel, including the production build, Stryker
on `domain` (`test:mutation`), Turborepo task parallelism, and reads and
searches. The measured cost of each run is in
`docs/development/testing.md#local-resource-cost`.

### Browser test execution policy

By default, agents should run the relevant unit, integration, and Hono contract
tests. Run one focused SPA spec on one project when a change touches the
browser boundary: `phone-chromium` runs every spec, while `desktop-chromium`
runs only `@matrix`-tagged ones. Run the full two-project SPA matrix only on
explicit request, at a migration checkpoint, or in CI. The local resource limits above
remain unchanged. Run `pnpm run ci` before pushing; it excludes browser
tests. `pnpm run ci:e2e` is the explicit production-build browser gate.

### Verification artifacts

Follow the artifact matrix in
`docs/development/testing.md#verification-artifacts`:

- Keep ephemeral artifacts (`apps/web/test-results/shots/`, Stryker reports)
  uncommitted; inspect them and record what each artifact proved against the
  ticket's checks in `/pr`'s `## Evidence` (no embedded images required).
- Capture a pre-edit `shot.spec.ts` "Before" screenshot when modifying an
  existing Web UI screen (or note "did not exist" for new screens).
- Run `pnpm --filter @bookkeeping/domain test:mutation` when touching
  `packages/domain` and summarize the score and survivors in `/pr`'s
  `## Evidence`.

### UI work

Load the `impeccable` skill before the first edit to anything a user sees in
`apps/web`: layout, styles, components, icons, or copy. This holds inside every
other skill, including `/implement`, and in every subagent. Use `/tdd` for
behavior and `impeccable` for how it looks. Screenshots and evidence follow
[Verification artifacts](#verification-artifacts).

`DESIGN.md` is the authority on the look; update it in the same change that
alters the look. `PRODUCT.md` holds the product facts.

### Review findings

Load the `second-pass` skill as soon as `code-review` or Impeccable's finish
review returns findings, before fixing or reporting any of them. This holds
inside every other skill, including `/implement`. The final report uses its
three groups: already fixed, left as is, and yours to decide. A ticket is done
only when it meets the
[done bar](docs/agents/issue-tracker.md#done-bar-for-a-ticket).

### Git workflow

Before editing tracked files, read `docs/development/workflow.md#git-workflow`
and inspect the current branch and working tree. When on `main`, automatically
create and switch to a task branch before editing. Reuse an existing branch only for the
same task; isolate unrelated work in another branch or worktree while
preserving uncommitted changes. Verify that the task branch is checked out.
Use the Host commands flow below when branch changes need host access.

### Host commands

When `pnpm run ci:e2e` or Git writes such as `git add`, `git commit`, or branch
changes must run outside the agent's sandbox, finish independent work first and
request host execution through the current harness's supported approval flow.
Name the operation and explain why it needs host access. If the harness has no
such flow or the request is rejected, give the user one exact command or short
command sequence to run on the host. Verify the test outcome or Git state before
claiming completion. Follow the browser resource limits above for `ci:e2e`.

### Commit messages

A commit message is one lowercase conventional subject of at most 72
characters, plus any trailers. The only permitted body is
`This reverts commit <full sha>.` on a `revert:` commit. A commit whose staged code
touches exactly one domain feature carries that feature's scope, and any other
commit has none. `commitlint.config.ts` is the authority and the commit-msg
hook enforces it; read its scope list before writing a message.

### Code conventions

Before writing, refactoring, or reviewing application code, read the
`docs/code-conventions.md` sections the change touches (naming, vocabulary
ownership, house-style enforcement); each `##` section stands alone, and
`grep -n '^## ' docs/code-conventions.md` lists them.

### Database schema changes

Schema changes ship as committed migrations, and production applies them on
deploy. Merging a PR that adds a migration authorizes it, so only the owner
merges one; leave it open for the owner. Follow the naming and workflow rules
in `docs/development/database-migrations.md`.

### Issue tracker

Issues and specs live in this repo's GitHub Issues, worked with the `gh` CLI. Before creating, fetching, or updating them, read `docs/agents/issue-tracker.md`.

### Triage labels

Use the five default triage labels. Before triaging issues, read `docs/agents/triage-labels.md`.

### Domain docs

This repo uses a single-context layout. Before exploring the codebase, read `docs/agents/domain.md` for domain documentation consumer rules.
