# Contributing to Musica

Thanks for your interest in Musica. Bug fixes, features, docs and typo fixes
are all welcome.

## Before you start

- For anything bigger than a small fix, open an issue or a
  [discussion](https://github.com/codila125/musica-app/discussions) first, so
  we can agree on the approach before you spend time on it.
- Read [AGENTS.md](./AGENTS.md). It describes how code is written here, and
  almost every rule in it is checked automatically.

## Setup

You'll need [Bun](https://bun.sh) (the version under `packageManager` in
`package.json`) and an
[Android development environment for Expo](https://docs.expo.dev/get-started/set-up-your-environment/).

```bash
bun install      # installs dependencies and enables the git hooks
bun run android  # builds the app and opens it on a device or emulator
```

For the desktop app you also need [rustup](https://rustup.rs) (it installs the
pinned toolchain by itself) and three cargo tools:

```bash
cargo install --locked cargo-deny cargo-llvm-cov cargo-machete
bun run desktop  # builds and opens the desktop app
```

Use Bun for everything. npm, pnpm, yarn and npx are rejected by the checks.

## Making a change

1. Branch off `preview`, the default branch. All pull requests go there.
2. Write a failing test first, then the code that makes it pass.
3. Commit with [Conventional Commits](https://www.conventionalcommits.org),
   for example `fix(player): resume after a phone call`. The git hooks run the
   type checker, linter, formatter, repository rules and tests on every commit,
   and check the message.
4. Run `bun run verify` before pushing. It runs the same code-quality checks
   as CI. The security scanners (gitleaks, Semgrep, typos, actionlint, zizmor
   and CodeQL) run in CI only.
5. Open a pull request against `preview` and fill in the template. Its sections
   are guidance; the description check is advisory and does not block merging.
   - **Summary:** the smallest view of the change, such as a diff sketch, call
     tree or pseudocode.
   - **Evidence:** before and after. Screenshots for visual changes, otherwise
     a test that failed and now passes.
   - **Merge Danger:** whether the change is easy to undo, and what it could
     break.
6. When the checks are green, a maintainer reviews and squash-merges it.

Commits and pull requests credit people, not tools. Leave out "generated
with …" footers and AI co-author lines; the checks reject them. Co-author lines
for people are fine.

## Commit types

The type decides whether a change appears in the release notes.

| Type                                               | Use for                             | Changelog       |
| -------------------------------------------------- | ----------------------------------- | --------------- |
| `feat`                                             | something new that listeners notice | yes, minor bump |
| `fix`                                              | a bug that listeners would notice   | yes, patch bump |
| `perf`                                             | performance improvements            | yes, patch bump |
| `refactor`, `test`, `docs`, `ci`, `chore`, `build` | everything else                     | no              |

CI and tooling work uses `ci:` or `chore:`, even when it fixes something.

## Checks

Every rule in AGENTS.md that a tool can judge runs in CI. Most also run locally
through the git hooks and `bun run verify`; the security scanners are CI-only.

| Rule                                         | Checked by                                                                      |
| -------------------------------------------- | ------------------------------------------------------------------------------- |
| Bun only, `bun.lock` only                    | `check:rules`; CI installs with `--frozen-lockfile`                             |
| TypeScript only, `strict` on                 | `check:rules`, `allowJs: false`                                                 |
| No `any`, no unexplained `@ts-` suppressions | Biome `noExplicitAny` and `noTsIgnore`; `check:rules` needs a reason and a link |
| Files under 500 lines                        | `check:rules`                                                                   |
| Explicit return types on exports             | TypeScript `isolatedDeclarations`                                               |
| Explicit null handling                       | TypeScript `noUncheckedIndexedAccess`, Biome `noNonNullAssertion`               |
| Named exports (default only in `src/app/`)   | Biome `noDefaultExport`                                                         |
| `@/` imports, no `../` in `src/`             | Biome `noRestrictedImports`                                                     |
| `type` over `interface`, no enums            | Biome `useConsistentTypeDefinitions`, `noEnum`                                  |
| At most 3 parameters                         | Biome `useMaxParams`                                                            |
| kebab-case or PascalCase file names          | Biome `useFilenamingConvention`                                                 |
| No dead code                                 | knip, TypeScript unused checks, Biome `noUnused*`                               |
| No duplication                               | jscpd, tests included                                                           |
| Test first                                   | a coverage floor that only rises, plus the pull request's Evidence              |
| `bun:test` with Given-When-Then comments     | `check:rules`                                                                   |
| TODOs have an owner or issue                 | `check:rules`                                                                   |
| Formatting and import order                  | `biome ci`                                                                      |
| Conventional Commits, no AI attribution      | `commit-msg` hook, `check:commits`, pull request title check                    |
| Pull request template (advisory)             | `Pull request description` check (not required to merge)                        |
| Safe, SDK-compatible dependencies            | `bun audit`, `expo-doctor`, Dependabot, dependency review                       |
| The app builds                               | `check:bundle` (Android `expo export`)                                          |
| No secrets or insecure code                  | gitleaks, Semgrep, CodeQL                                                       |
| Spelling                                     | typos                                                                           |
| Safe workflows                               | actionlint, zizmor, actions pinned to commits                                   |

The desktop app in `desktop/` has the same rules, checked by Rust tools through
`bun run desktop:verify`:

| Rule                                             | Checked by                                        |
| ------------------------------------------------ | ------------------------------------------------- |
| No `unsafe`, `unwrap`, `panic!` or bare indexing | rustc and clippy, every lint an error             |
| Small functions, few parameters, shallow nesting | limits in `desktop/clippy.toml`                   |
| Exceptions on one item, with a reason            | clippy `allow_attributes*`, `check:rules`         |
| No dead code or unused crates                    | rustc `unused`, cargo-machete                     |
| No duplication                                   | jscpd                                             |
| Test first, Given-When-Then, no ignored tests    | cargo-llvm-cov with a rising floor, `check:rules` |
| Formatting                                       | rustfmt                                           |
| Safe crates with known licences and sources      | cargo-deny, Dependabot, dependency review         |
| Builds on macOS and Linux                        | the `Desktop checks` jobs                         |

Naming, one job per function, useful comments and render-only components are
judged in review.

Required status checks come from the branch rulesets. They include CodeQL and
Dependency review alongside the quality, security and workflow jobs.

A bot also comments on each pull request saying whether it changes the native
layer. If it does, shipping it needs a new APK instead of an over-the-air
update.

## Native smoke test

The Bun tests stub every native module, so playback, lock-screen controls, secure
storage and downloads need a device check. Before shipping an APK, or when a change
touches those paths, run the checklist in
[docs/native-smoke.md](./docs/native-smoke.md).

## Branches and releases

| Branch    | Accepts pull requests from | Merge method | Ships to |
| --------- | -------------------------- | ------------ | -------- |
| `preview` | any branch                 | squash       | testers  |
| `main`    | `preview` only             | merge commit | everyone |

Merging into `preview` doesn't ship anything. To send the current `preview`
branch to testers, run the **deploy-preview** workflow from the Actions tab, or:

```bash
gh workflow run deploy-preview.yml --ref preview
```

Merging into `main` ships automatically, unless the merge only touches CI,
tooling, tests or docs. Both deploys send an over-the-air update when only
JavaScript changed, or build a new APK when the native layer changed.

[release-please](https://github.com/googleapis/release-please) keeps a release
pull request open against `preview` with the next version and changelog.
Nothing is released until a maintainer merges it.

Dependabot proposes dependency updates weekly. It skips the Expo SDK, React,
React Native and TypeScript, which are updated with `bunx expo install --fix`
so they stay on versions the SDK supports.

Musica currently has one maintainer, so no approving review is required.
GitHub does not let a maintainer approve their own pull request. The
repository-admin role has an `always` bypass on both branch rulesets and on the
release-tag ruleset. It exists for recovery and unavoidable CI failures;
routine merges still wait for the required checks. A bypass is recorded on the
pull request and in the audit log. The production environment is restricted to
`main` and waits 20 minutes before a deployment runs.

### Releasing (maintainers)

1. Merge the release pull request into `preview` using the admin bypass, since
   pull requests opened by bots don't run CI. This tags the version and
   drafts its release, which stays hidden for now.
2. Open a pull request from `preview` to `main` and merge it with a merge
   commit once the checks pass. Production is updated, `musica.apk` with its
   SHA-256 is attached, and the release is published as latest.
   `releases/latest/download/musica.apk` always serves the current version.

Phones find a new APK by its version, so never merge a native change into `main`
without a release pull request.

A desktop release also updates its formula and Mac cask in the Homebrew tap, where
the app looks for updates. That needs a `HOMEBREW_TAP_TOKEN` secret in the
production environment. Without it, copy `musica-desktop.rb` to `Formula/` and
`musica-app.rb` to `Casks/` from the release by hand.

Both branches are protected by the rulesets in
[.github/rulesets/](./.github/rulesets/): pull requests only, all checks green,
no force pushes or deletion, with a bypass for admins only. The release-tag
ruleset additionally stops a `v*` tag from being deleted or moved. These JSON
files are a copy for review and for setting up a new clone; they are not
applied automatically. To apply them to a new copy of the repository:

```bash
for ruleset in .github/rulesets/*.json; do
  gh api -X POST repos/codila125/musica-app/rulesets --input "$ruleset"
done
```

## Reporting issues

Report bugs and feature requests in
[issues](https://github.com/codila125/musica-app/issues/new/choose) and ask
questions in [Discussions](https://github.com/codila125/musica-app/discussions).
Report security problems privately as described in [SECURITY.md](./SECURITY.md).

By taking part, you agree to follow the
[Code of Conduct](./CODE_OF_CONDUCT.md).
