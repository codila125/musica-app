import type { PaletteName } from '@/shared/palettes';

export type ThemeReveal = {
  readonly paletteName: PaletteName;
  /** Where the new theme starts to spread, in window coordinates. */
  readonly origin: { readonly x: number; readonly y: number };
  /** Switches the theme once the window is covered. Must not reject. */
  readonly apply: () => Promise<void>;
};

let current: ThemeReveal | null = null;
const listeners = new Set<() => void>();

function publish(reveal: ThemeReveal | null): void {
  current = reveal;
  for (const listener of listeners) listener();
}

/** Spreads the new theme over the app before switching to it, or switches at once with nothing to show it on. */
export function revealTheme(reveal: ThemeReveal): void {
  if (listeners.size === 0) {
    void reveal.apply();
    return;
  }
  publish(reveal);
}

export function finishThemeReveal(): void {
  publish(null);
}

export function getThemeReveal(): ThemeReveal | null {
  return current;
}

export function subscribeToThemeReveal(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
