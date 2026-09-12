import type { Track } from '@/shared/types/track';

/**
 * A shuffled copy of `tracks`, using a Fisher-Yates pass. `random` is injected
 * so the order can be pinned in tests.
 */
export function shuffleTracks(
  tracks: readonly Track[],
  random: () => number = Math.random,
): readonly Track[] {
  const shuffled = [...tracks];

  for (let index = shuffled.length - 1; index > 0; index--) {
    const swapWith = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[swapWith]] = [shuffled[swapWith], shuffled[index]];
  }

  return shuffled;
}
