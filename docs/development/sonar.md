# Sonar analysis

## SonarQube Cloud

SonarQube Cloud analyzes every pull request into `main` and every push to
`main` in the `SonarQube Cloud` workflow
([ADR 0015](../adr/0015-sonar-analysis-in-sonarqube-cloud.md)). Findings on a
pull request's new code appear as an advisory check and a comment, never a merge
gate. Pushes to `main` build the project's history and new-code baseline. The
project is
[`boonyarit-iamsaard_bookkeeping`](https://sonarcloud.io/project/overview?id=boonyarit-iamsaard_bookkeeping),
configured by `sonar-project.properties`.

- **Profile:** the Free plan keeps JavaScript and TypeScript on the default
  **Sonar way core**, a smaller rule set than the local scan's **Sonar way
  comprehensive** profile. Rules outside core, including S9382, show up only in a
  [local scan](#local-sonarqube).
- **Scope:** only pull requests targeting `main` are analyzed, so the upper pull
  requests in a stack have no Sonar check.
- **Secrets:** the scan needs the `SONAR_TOKEN` repository secret. Runs without
  it, such as Dependabot and fork pull requests, skip the scan.
- **Reports:** `pnpm sonar:report --pr <number>` or
  `pnpm sonar:report --branch <name>` (default `main`) writes that scope's open
  issues and security hotspots to `.sonar-reports/issues.json` and
  `issues.md`, in the local scan's report shape, with repository-relative paths
  and links to SonarQube Cloud. It reads the public API, so it needs no token
  and no Docker. It is a light task, outside the
  [resource limits](../../AGENTS.md#local-resource-limits), and may run
  alongside tests. It fails when the scope has no analysis yet.
- **Editor:** for feedback while editing, install SonarQube for IDE and bind it
  in connected mode to the organization `boonyarit-iamsaard` and that project.
  It runs natively, needs no Docker, and applies the project's Cloud rules.

## Local SonarQube

The local scan runs SonarQube Community Build with its built-in **Sonar way
comprehensive** profile on demand. It is optional and runs when the project
owner requests a sweep or when you choose to inspect code quality; it is not
part of `pnpm run ci`, GitHub Actions, or commit hooks, and its quality gate
blocks nothing.

Run one scan:

```bash
pnpm sonar:scan
```

Each scan is one-off. It removes anything an earlier scan left behind, starts a
SonarQube Community Build container on a free loopback port, replaces the
default admin password with a random one, creates the private `bookkeeping`
project with the **Sonar way comprehensive** profile and an analysis token, and
runs the scanner. The scanner is the npm-distributed `@sonar/scan`, run
natively on the host, not in a container: a bind-mounted scanner container
reads every `node_modules` file through Docker Desktop's file share and stalls
on native Windows. On its first run it downloads a JRE and the scanner engine
from the server into `~/.sonar/cache`, so no Java install is needed. The scan
then waits for the server to process the analysis, writes the issues and
detailed security hotspots to `.sonar-reports/issues.json` and
`.sonar-reports/issues.md`, and removes every container, volume, and network it
created, also when the scan fails or you interrupt it. No credentials are
saved; without `--keep`, nothing but the reports and the scanner's
`.scannerwork/` directory outlives the run (`pnpm sonar:clean` removes a kept
stack). Run one scan at a time: a new scan first removes any other scan's
stack, including one still running. The run needs no environment file.

Reports are Git-ignored and overwritten by the next scan. Because every scan
starts from an empty server, they list the issues in the scanned code only:
there is no history, new-code period, or dashboard triage between scans. JSON
preserves issue fields, related locations, rules, and hotspot details; Markdown
provides a readable list.

| Flag             | Effect                                                                                                |
| ---------------- | ----------------------------------------------------------------------------------------------------- |
| `--keep`         | Leave SonarQube running after the export and print its URL and admin password; the reports link to it |
| `--purge-images` | Also remove the SonarQube image, which the next scan downloads again                                  |

Pass a flag after the script name, as in `pnpm sonar:scan --keep`.
`pnpm sonar:clean` removes a kept or abandoned stack without scanning, and
also accepts `--purge-images`.

The scan reads the same `sonar-project.properties` as SonarQube Cloud, only
under the local project key. It classifies colocated Vitest tests and
`apps/web/tests/` as test code and skips the generated route tree and API
client. It does not run tests or import coverage.

The server uses SonarQube's embedded database, which is meant for evaluation
only and suits a server that never outlives one scan. It disables
Elasticsearch bootstrap checks for local development.

### Upgrading the pin

`docker-compose.sonar.yaml` pins the server image by version and digest, and
`scripts/sonar/server.ts` names the profile, so every machine reports the same
findings for a commit. Nothing updates the pin automatically, because CI does
not run this scan. To upgrade:

1. Pick a `<version>-community` tag and read its multi-platform digest with
   `docker buildx imagetools inspect sonarqube:<tag>`.
2. Change the version and digest together in `docker-compose.sonar.yaml`.
3. Run `pnpm sonar:scan`. It fails if the new version lacks **Sonar way
   comprehensive** for an analyzed language. In its log, check that every
   `Quality profile for` line names that profile, and add any language that
   doesn't to `ANALYZED_LANGUAGES` in `scripts/sonar/server.ts` and to its unit
   test.
4. Record the change in the issue count in the pull request.

See the official [Docker setup](https://docs.sonarsource.com/sonarqube-community-build/server-installation/from-docker-image/set-up-and-start-container)
and [npm scanner guide](https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/scanners/npm/introduction).
