# Contributing to Musica

Thanks for helping. Read [AGENTS.md](./AGENTS.md) first. It is the contract
for how code is written here, and every rule in it that a machine can check is
checked — locally by git hooks and `bun run verify`, and again in CI.

## Setup

Requirements: [Bun](https://bun.sh) (the version in `package.json`'s
`packageManager`) and an Expo development build environment.

```bash
bun install        # also points git at the hooks in .githooks/
bun run android
```

Use Bun only — never npm, pnpm, yarn, or npx.

## Making a change

1. Open an issue first for anything larger than a small fix, so the approach
   can be agreed before you write code.
2. Branch from `preview` and open your pull request against `preview`.
3. Write a failing test first, then the code that makes it pass.
4. Commit with [Conventional Commits](https://www.conventionalcommits.org).
   The `pre-commit` hook runs typecheck, lint, formatting, repo rules and
   tests; the `commit-msg` hook checks the message.
5. Before opening a pull request, run the full gate CI runs:

   ```bash
   bun run verify
   ```

6. Open a pull request and fill in the template. CI must be green to merge.

## How each rule is enforced

| AGENTS.md rule                                                                      | Checked by                                                                                                                                   |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Bun only, `bun.lock` only                                                           | `check:rules` (foreign lockfiles, npm/npx/yarn/pnpm in scripts and workflows), CI `--frozen-lockfile`                                        |
| TypeScript only, `strict` on                                                        | `check:rules` (no `.js`, `strict: true`), `allowJs: false`                                                                                   |
| No `any`, no unexplained `@ts-` suppressions                                        | Biome `noExplicitAny`, `noTsIgnore`; `check:rules` (reason + issue link)                                                                     |
| 500-line cap                                                                        | `check:rules`                                                                                                                                |
| Explicit return types on exports                                                    | TypeScript `isolatedDeclarations`                                                                                                            |
| Null handling explicit                                                              | TypeScript `noUncheckedIndexedAccess`, Biome `noNonNullAssertion`                                                                            |
| Named exports (default only in `src/app/`)                                          | Biome `noDefaultExport`                                                                                                                      |
| `@/` alias, no parent-relative imports in `src/`                                    | Biome `noRestrictedImports`                                                                                                                  |
| `type` over `interface`, no enums                                                   | Biome `useConsistentTypeDefinitions`, `noEnum`                                                                                               |
| Max 3 parameters                                                                    | Biome `useMaxParams`                                                                                                                         |
| File naming (kebab-case / PascalCase)                                               | Biome `useFilenamingConvention`                                                                                                              |
| No dead code                                                                        | knip, TypeScript `noUnusedLocals`/`noUnusedParameters`, Biome `noUnused*`                                                                    |
| DRY                                                                                 | jscpd (zero clones anywhere, tests included)                                                                                                 |
| TDD                                                                                 | coverage floor in `scripts/repo-rules/check-coverage.ts` (only ever raised), the failing-then-passing test under the pull request's Evidence |
| `bun:test`, Given-When-Then                                                         | `check:rules`                                                                                                                                |
| TODOs have an owner or issue                                                        | `check:rules`                                                                                                                                |
| Formatting and import order                                                         | `biome ci` over the whole repository                                                                                                         |
| Conventional Commits, no AI attribution                                             | `commit-msg` hook, CI `check:commits`, pull request title check                                                                              |
| Pull request uses the Summary / Evidence / Merge Danger template, no AI attribution | CI `Pull request description` (`scripts/repo-rules/check-pull-request.ts`)                                                                   |
| Secure dependencies, Expo SDK alignment                                             | `bun audit` (high and critical), `expo-doctor`, Dependabot, dependency review (public repo)                                                  |
| The app actually bundles                                                            | `check:bundle` (`expo export` for Android)                                                                                                   |
| No leaked secrets, no insecure code                                                 | gitleaks over the full history, Semgrep, CodeQL (public repo)                                                                                |
| Spelling                                                                            | typos                                                                                                                                        |
| Secure workflows                                                                    | actionlint, zizmor (pedantic), SHA-pinned actions enforced by GitHub                                                                         |

Rules no tool can judge — naming by intent, no abbreviations, one job per
function, comments that explain _why_, dumb components, checking the Expo v58
docs — are enforced in review.

On every pull request a bot comments whether the change alters the native
fingerprint — that is, whether shipping it needs a new APK instead of an
over-the-air update.

## Branches, releases and deploys

| Branch    | Receives pull requests from     | Merge method | Deploys to              |
| --------- | ------------------------------- | ------------ | ----------------------- |
| `preview` | any branch (the default branch) | squash       | the **preview** channel |
| `main`    | `preview` only                  | merge commit | **production**          |

Each deploy publishes an over-the-air update when the native layer is
unchanged, or builds a new APK on EAS when it changed. Merges that only touch
CI, tooling, tests or docs skip the deploy (see `scripts/deploy/app-changes.ts`).

Versioning is automatic, driven by Conventional Commits through
[release-please](https://github.com/googleapis/release-please). Merging a pull
request never releases by itself: release-please keeps one release pull request
open against `preview` with the next version and the changelog, and you choose
when to merge it. Only user-facing types count — `feat` (minor), `fix` and
`perf` (patch), `revert`, and `!` or `BREAKING CHANGE` (major). `refactor`,
`build`, `chore`, `docs`, `test` and `ci` are left out of the changelog and
never trigger a release, so label CI and tooling work `ci:` or `chore:`, not
`fix:`. Dependabot labels app dependency updates `fix(deps)` and tooling
updates `chore(deps)`. It leaves Expo SDK packages, React, React Native and
TypeScript alone: update those with `bunx expo install --fix` so they stay on
the versions the SDK pins.

Merging the release pull request tags the version as a GitHub pre-release.
Merging `preview` into `main` deploys that version to production, promotes the release
to latest and attaches the APK as `musica.apk` with its SHA-256, so
`releases/latest/download/musica.apk` always installs the current version.

Both branches are protected by the rulesets in
[.github/rulesets/](./.github/rulesets/): pull requests only, every CI check
green, no force pushes or deletion. Only repository admins can bypass them.
Apply them with:

```bash
for ruleset in .github/rulesets/*.json; do
  gh api -X POST repos/codila125/musica-app/rulesets --input "$ruleset"
done
```

## Reporting bugs and security issues

Bugs and feature ideas go in [GitHub issues](../../issues/new/choose).
Security problems do not — follow [SECURITY.md](./SECURITY.md).

By participating you agree to the [Code of Conduct](./CODE_OF_CONDUCT.md).
