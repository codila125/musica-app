# Musica — Agent & Contributor Guide

Music player app. This file is the contract for how code is written here.
Read it fully before touching anything. Instructions here override defaults.

---

## Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v58.0.0/
before writing any code. Do not rely on memory of older Expo APIs — the SDK
has breaking changes. When unsure of an API, check the versioned docs first.

---

## Non-negotiables

These are hard rules. A change that violates one is rejected, no exceptions.

1. **Bun only.** `bun` for everything — install, run, test, scripts. Never
   `npm`, `pnpm`, `yarn`, `npx`. Use `bunx` when you need the `npx` behavior.
   No `package-lock.json`, no `pnpm-lock.yaml`, no `yarn.lock` — only `bun.lock`.
2. **TypeScript, strictly** (Rust in `desktop/`; see "Desktop app"). No `.js` source files. No `any`. No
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

Before any commit: `bun run typecheck && bun run lint && bun test` must pass
(the `pre-commit` hook runs them). Before pushing: `bun run verify` — the full
gate CI enforces, including dead code, duplication, coverage and dependency
checks. Never bypass the hooks with `--no-verify`.

---

Desktop app (`desktop/`): `bun run desktop` runs it, `bun run desktop:lint` and
`bun run desktop:test` are its quick checks, and `bun run desktop:verify` is its
full gate. The `pre-commit` hook runs the quick ones when a commit touches it.
`bun run desktop:servers` tests the client against a real Navidrome and Jellyfin
in Docker, for changes to `src/servers`; `bun run desktop:package` builds what a
release ships.

---

## Desktop app (Rust)

`desktop/` is Musica for macOS and Linux, written in Rust with
[Rune](https://github.com/anomalyco/rune). Everything else in this file applies
there too: test first, 500 lines, no duplication, no dead code, plain names,
Given-When-Then tests. This section says what those rules mean in Rust.

**Structure**

- Organize by feature, as in `src/`: a feature owns its views, logic and tests.
- One binary crate, no library, so the compiler sees every unused function.
- `platform/` is the desktop's `lib/`: audio output, files, network, keychain and
  media keys sit behind our own types. Nothing else names those crates.
- `views` only turn state into elements and emit events. State changes live in
  plain functions that need no window to test.
- Never block the UI thread. Network, disk and keychain work runs on a worker
  and comes back through `AppHandle::update`.
- `foo.rs` with `foo/bar.rs` beside it, never `foo/mod.rs`.

**Conventions**

| Rule                      | In Rust                                                             |
| ------------------------- | ------------------------------------------------------------------- |
| No `any`                  | No `Box<dyn Any>`, no stringly typed state                          |
| No non-null `!`           | No `unwrap`, `expect`, `panic!` or `[index]` outside tests          |
| Discriminated unions      | `enum` with data, never a `bool` beside an `Option`                 |
| Model expected failures   | `Result` with an error `enum`; the UI turns it into words           |
| No swallowed errors       | Handle it, return it or log it; `let _ =` on a `Result` is rejected |
| Prefer `readonly`         | Borrow by default, `clone` only when ownership is needed            |
| At most 3 parameters      | Same, `self` not counted; then a struct                             |
| No boolean trap           | An `enum`, not a second `bool` parameter                            |
| Files, functions          | `snake_case.rs`, `snake_case()`                                     |
| Types, constants          | `PascalCase`, `UPPER_SNAKE_CASE`                                    |
| Suppression with a reason | `#[expect(lint, reason = "...")]` on one item, never `allow`        |

- `unsafe` is forbidden. A crate that needs it belongs behind `platform/`.
- `bun run desktop:lint` treats every lint in `desktop/Cargo.toml` as an error.
  Limits in `desktop/clippy.toml` only get stricter.
- Tests sit in `#[cfg(test)] mod tests` in the file they test, or in
  `foo/tests.rs` when that would pass 500 lines. Views are tested headlessly
  through Rune's `Runtime`: press what the listener presses, assert what they see.
- Rune is pinned to one commit. Read its docs at that commit, not from memory.
- Before adding a crate, check that `std` or Rune cannot do it. `cargo deny`
  reviews its licence, advisories and source.

---

## Project structure

Organize by feature, not by type. A feature owns its components, hooks, logic,
and tests together.

Rules:

- Routes in `src/app/` are thin. They wire features together, hold no business logic.
- `shared/` is for code used by 2+ features. One feature using it → it lives in
  that feature.
- `lib/` isolates external dependencies so the rest of the code depends on our
  interface, not theirs. Swapping an audio library touches only `lib/`.

---

## Naming conventions

| Thing                    | Convention          | Example                    |
| ------------------------ | ------------------- | -------------------------- |
| Files (code)             | kebab-case          | `player-service.ts`        |
| React components (file)  | PascalCase          | `TrackRow.tsx`             |
| Component name           | PascalCase          | `function TrackRow()`      |
| Hooks                    | camelCase, `use`    | `usePlaybackState`         |
| Variables / functions    | camelCase           | `currentTrack`, `playNext` |
| Types / interfaces       | PascalCase, no `I`  | `Track`, `PlayerState`     |
| Enums / enum-likes       | PascalCase members  | `RepeatMode.All`           |
| Constants (module-level) | UPPER_SNAKE_CASE    | `MAX_QUEUE_SIZE`           |
| Booleans                 | `is`/`has`/`should` | `isPlaying`, `hasArtwork`  |
| Event handlers           | `handle` + event    | `handlePressPlay`          |
| Handler props            | `on` + event        | `onPressPlay`              |
| Test files               | `*.test.ts(x)`      | `player-service.test.ts`   |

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
- **No default exports** except where a framework requires it (e.g. `src/app/`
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
import { describe, expect, it } from 'bun:test';
import { advanceQueue } from './player-service';

describe('advanceQueue', () => {
  it('plays the next track when one exists', () => {
    // Given a queue positioned before the last track
    const queue = makeQueue(['a', 'b', 'c'], { index: 0 });

    // When the queue advances
    const next = advanceQueue(queue);

    // Then it moves to the following track
    expect(next.index).toBe(1);
    expect(next.currentTrackId).toBe('b');
  });

  it('stops at the end when repeat is off', () => {
    // Given the queue on its last track with repeat disabled
    const queue = makeQueue(['a', 'b'], { index: 1, repeat: RepeatMode.Off });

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

- Components stay dumb: render state, emit events. No business logic in JSX.

---

## Errors

- Fail loud in dev, degrade gracefully in the UI. Never swallow errors silently.
- Model expected failures in the type system (result/discriminated unions),
  reserve `throw` for truly exceptional cases.
- Every `catch` either handles or rethrows with context. No empty catches.

---

## Comments

- Code explains _what_; comments explain _why_ when it isn't obvious.
- No comments restating the code. No commented-out code. No TODO without an
  owner or issue link.

---

## Git

- Conventional Commits: `feat:`, `fix:`, `refactor:`, `test:`, `chore:`, `docs:`.
- Small, focused commits. One logical change each.
- Never commit failing tests, `any`, or files over 500 lines.
- No AI attribution: no `Co-Authored-By` trailers crediting an AI tool, no
  "generated with" footers. Co-author trailers for people are fine.

---

## Definition of done

- [ ] Test written first, failed first, now passes
- [ ] `bun run typecheck` clean
- [ ] `bun run lint` clean
- [ ] `bun test` green
- [ ] No file over 500 lines
- [ ] No `any`, no dead code, no duplication
- [ ] Checked Expo v58 docs for any SDK API used
