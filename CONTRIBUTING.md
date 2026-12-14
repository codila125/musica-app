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
2. Branch from `main`.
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

| AGENTS.md rule                                   | Checked by                                                                                            |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| Bun only, `bun.lock` only                        | `check:rules` (foreign lockfiles, npm/npx/yarn/pnpm in scripts and workflows), CI `--frozen-lockfile` |
| TypeScript only, `strict` on                     | `check:rules` (no `.js`, `strict: true`), `allowJs: false`                                            |
| No `any`, no unexplained `@ts-` suppressions     | Biome `noExplicitAny`, `noTsIgnore`; `check:rules` (reason + issue link)                              |
| 500-line cap                                     | `check:rules`                                                                                         |
| Explicit return types on exports                 | TypeScript `isolatedDeclarations`                                                                     |
| Null handling explicit                           | TypeScript `noUncheckedIndexedAccess`, Biome `noNonNullAssertion`                                     |
| Named exports (default only in `src/app/`)       | Biome `noDefaultExport`                                                                               |
| `@/` alias, no parent-relative imports in `src/` | Biome `noRestrictedImports`                                                                           |
| `type` over `interface`, no enums                | Biome `useConsistentTypeDefinitions`, `noEnum`                                                        |
| Max 3 parameters                                 | Biome `useMaxParams`                                                                                  |
| File naming (kebab-case / PascalCase)            | Biome `useFilenamingConvention`                                                                       |
| No dead code                                     | knip, TypeScript `noUnusedLocals`/`noUnusedParameters`, Biome `noUnused*`                             |
| DRY                                              | jscpd (zero clones anywhere, tests included)                                                          |
| TDD                                              | coverage floor in `scripts/repo-rules/check-coverage.ts` (only ever raised), PR checklist             |
| `bun:test`, Given-When-Then                      | `check:rules`                                                                                         |
| TODOs have an owner or issue                     | `check:rules`                                                                                         |
| Formatting                                       | Biome formatter                                                                                       |
| Conventional Commits, no co-author trailers      | `commit-msg` hook, CI `check:commits`                                                                 |
| Secure dependencies, Expo SDK alignment          | `bun audit` (high and critical), `expo-doctor`, Dependabot                                            |
| Secure workflows                                 | actionlint, zizmor (pedantic)                                                                         |

Rules no tool can judge — naming by intent, no abbreviations, one job per
function, comments that explain _why_, dumb components, checking the Expo v58
docs — are on the pull request checklist and enforced in review.

## Reporting bugs and security issues

Bugs and feature ideas go in [GitHub issues](../../issues/new/choose).
Security problems do not — follow [SECURITY.md](./SECURITY.md).

By participating you agree to the [Code of Conduct](./CODE_OF_CONDUCT.md).
