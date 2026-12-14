# Contributing to Musica

Thanks for helping. Read [AGENTS.md](./AGENTS.md) first — it is the contract
for how code is written here, and pull requests that break its non-negotiables
are not merged.

## Setup

Requirements: [Bun](https://bun.sh) (the version in `package.json`'s
`packageManager`) and an Expo development build environment.

```bash
bun install
bun run android
```

Use Bun only — never npm, pnpm, yarn, or npx.

## Making a change

1. Open an issue first for anything larger than a small fix, so the approach
   can be agreed before you write code.
2. Branch from `main`.
3. Write a failing test first, then the code that makes it pass.
4. Run the checks CI runs:

   ```bash
   bun run typecheck && bun run lint && bun test
   ```

5. Commit with [Conventional Commits](https://www.conventionalcommits.org)
   (`feat:`, `fix:`, `refactor:`, `test:`, `chore:`, `docs:`), one logical
   change per commit.
6. Open a pull request and fill in the template.

## Reporting bugs and security issues

Bugs and feature ideas go in [GitHub issues](../../issues/new/choose).
Security problems do not — follow [SECURITY.md](./SECURITY.md).

By participating you agree to the [Code of Conduct](./CODE_OF_CONDUCT.md).
