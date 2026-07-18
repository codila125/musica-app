# Musica — Agent & Contributor Guide

Music player app. This file is the contract for how code is written here.
Read it fully before touching anything. Instructions here override defaults.

---

## Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v57.0.0/
before writing any code. Do not rely on memory of older Expo APIs — the SDK
has breaking changes. When unsure of an API, check the versioned docs first.

---

## Non-negotiables

These are hard rules. A change that violates one is rejected, no exceptions.

1. **Bun only.** `bun` for everything — install, run, test, scripts. Never
   `npm`, `pnpm`, `yarn`, `npx`. Use `bunx` when you need the `npx` behavior.
   No `package-lock.json`, no `pnpm-lock.yaml`, no `yarn.lock` — only `bun.lock`.
2. **TypeScript, strictly.** No `.js` source files. No `any`. No
   `@ts-ignore` / `@ts-expect-error` without a one-line comment saying why and
   a linked issue. `strict: true` in `tsconfig.json` stays on.
3. **500-line cap.** No file exceeds 500 lines. Hitting the limit is a signal
   the file does too much — split by responsibility, not by arbitrary cut.
4. **TDD, failing test first.** Every function is written test-first: write
   the test, watch it fail, then make it pass. No production code without a
   test that drove it. (See "Testing".)
5. **DRY.** Duplicated logic gets extracted the second time it appears, not
   the third. Reuse what already exists in the repo before writing new code.
6. **Every line has meaning.** No dead code, no speculative abstractions, no
   "for later" scaffolding, no commented-out blocks. If it's not used now,
   it doesn't get committed.

---

## Commands

```bash
bun install            # install deps
bun run start          # start Expo dev server
bun run ios            # run on iOS simulator
bun run android        # run on Android
bun test               # run all tests
bun test --watch       # TDD loop
bun run typecheck      # tsc --noEmit
bun run lint           # biome lint
bun run format         # biome check --write
```

Before any commit: `bun run typecheck && bun run lint && bun test` must pass.

---

## Project structure

Organize by feature, not by type. A feature owns its components, hooks, logic,
and tests together.

```
src/
  features/
    player/
      components/        # player-specific UI
      hooks/             # usePlayer, useSeek, ...
      player.service.ts  # playback logic
      player.types.ts
      player.test.ts
    library/
    playlist/
  shared/
    components/          # cross-feature UI primitives
    hooks/
    utils/
    types/
  lib/                   # thin wrappers over native/3rd-party (audio SDK, fs)
  app/                   # expo-router routes only — no logic
```

Rules:
- Routes in `app/` are thin. They wire features together, hold no business logic.
- `shared/` is for code used by 2+ features. One feature using it → it lives in
  that feature.
- `lib/` isolates external dependencies so the rest of the code depends on our
  interface, not theirs. Swapping an audio library touches only `lib/`.

---

## Naming conventions

| Thing                     | Convention            | Example                     |
|---------------------------|-----------------------|-----------------------------|
| Files (code)              | kebab-case            | `player-service.ts`         |
| React components (file)   | PascalCase            | `TrackRow.tsx`              |
| Component name            | PascalCase            | `function TrackRow()`       |
| Hooks                     | camelCase, `use`      | `usePlaybackState`          |
| Variables / functions     | camelCase             | `currentTrack`, `playNext`  |
| Types / interfaces        | PascalCase, no `I`    | `Track`, `PlayerState`      |
| Enums / enum-likes        | PascalCase members    | `RepeatMode.All`            |
| Constants (module-level)  | UPPER_SNAKE_CASE      | `MAX_QUEUE_SIZE`            |
| Booleans                  | `is`/`has`/`should`   | `isPlaying`, `hasArtwork`   |
| Event handlers            | `handle` + event      | `handlePressPlay`           |
| Handler props             | `on` + event          | `onPressPlay`               |
| Test files                | `*.test.ts(x)`        | `player-service.test.ts`    |

- No abbreviations. `button` not `btn`, `configuration` not `cfg`, `index` not `idx`.
- Name by intent, not implementation. `retryLimit` not `threeTimes`.

---

## TypeScript standards

- **`type` for shapes and unions, `interface` only when declaration-merging is
  needed.** Be consistent within a file.
- **No `any`.** Use `unknown` at boundaries and narrow. Prefer generics over
  loosening types.
- **Prefer `readonly` and immutability.** `readonly Track[]`, `as const` for
  literals. Don't mutate inputs.
- **Discriminated unions over boolean flags** for state:
  `{ status: 'loading' } | { status: 'ready'; track: Track } | { status: 'error'; error: string }`.
- **No enums for simple sets** — use `as const` union types unless you need a
  runtime object.
- **Explicit return types on exported functions.** Inference is fine for locals.
- **Null-handling explicit.** No non-null `!` assertions except where the type
  system genuinely can't see it, with a comment.
- **No default exports** except where a framework requires it (e.g. `app/`
  route files). Named exports everywhere else — they refactor and grep cleanly.
- Path alias `@/` maps to `src/`. No `../../../` imports.

---

## Functions

- One job per function. If the name needs "and", split it.
- Keep them short. A function that doesn't fit on a screen is doing too much.
- Max ~3 params — past that, pass an options object.
- Pure where possible. Push side effects (audio I/O, storage, network) to the
  edges (`lib/`, services). Pure core is trivially testable.
- Early return over nested `if`. Guard clauses at the top.
- No boolean trap params — `play({ fromStart: true })` not `play(true)`.

---

## Testing

TDD is mandatory. The loop is: **red → green → refactor.** Write a failing
test, make it pass with the minimum code, then clean up.

**Given-When-Then structure.** Every test names the scenario in GWT terms.

```ts
import { describe, expect, it } from "bun:test";
import { advanceQueue } from "./player-service";

describe("advanceQueue", () => {
  it("plays the next track when one exists", () => {
    // Given a queue positioned before the last track
    const queue = makeQueue(["a", "b", "c"], { index: 0 });

    // When the queue advances
    const next = advanceQueue(queue);

    // Then it moves to the following track
    expect(next.index).toBe(1);
    expect(next.currentTrackId).toBe("b");
  });

  it("stops at the end when repeat is off", () => {
    // Given the queue on its last track with repeat disabled
    const queue = makeQueue(["a", "b"], { index: 1, repeat: RepeatMode.Off });

    // When the queue advances
    const next = advanceQueue(queue);

    // Then playback stops and the index does not move
    expect(next.isPlaying).toBe(false);
    expect(next.index).toBe(1);
  });
});
```

Rules:
- Use `bun:test` (`describe` / `it` / `expect`). No Jest, no Vitest.
- Each `it` is one behavior. The description reads as "it <does something>".
- The three GWT phases separated by blank lines, each with a one-line comment.
- Test behavior, not implementation. Assert on outputs and observable state,
  not private internals.
- One assert-concept per test. Multiple `expect`s are fine if they check the
  same behavior.
- Build test data with named factories/builders (`makeQueue`, `makeTrack`) —
  keeps tests readable and DRY.
- No logic in tests (no loops/conditionals deciding the assertion).
- Pure logic is unit-tested directly. UI gets tested through behavior
  (React Native Testing Library) — test what the user sees, not props.

---

## State & side effects

- Keep playback/business logic in plain TS services and pure functions —
  framework-independent, fully unit-testable.
- Components stay dumb: render state, emit events. No business logic in JSX.
- Isolate all native/audio/storage access behind `lib/` interfaces.

---

## Errors

- Fail loud in dev, degrade gracefully in the UI. Never swallow errors silently.
- Model expected failures in the type system (result/discriminated unions),
  reserve `throw` for truly exceptional cases.
- Every `catch` either handles or rethrows with context. No empty catches.

---

## Comments

- Code explains *what*; comments explain *why* when it isn't obvious.
- No comments restating the code. No commented-out code. No TODO without an
  owner or issue link.

---

## Git

- Conventional Commits: `feat:`, `fix:`, `refactor:`, `test:`, `chore:`, `docs:`.
- Small, focused commits. One logical change each.
- Never commit failing tests, `any`, or files over 500 lines.
- No `Co-Authored-By` trailers.

---

## Definition of done

- [ ] Test written first, failed first, now passes
- [ ] `bun run typecheck` clean
- [ ] `bun run lint` clean
- [ ] `bun test` green
- [ ] No file over 500 lines
- [ ] No `any`, no dead code, no duplication
- [ ] Checked Expo v57 docs for any SDK API used
