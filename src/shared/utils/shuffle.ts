/**
 * A shuffled copy of `items`, using a Fisher-Yates pass. `random` is injected
 * so the order can be pinned in tests.
 */
export function shuffle<T>(items: readonly T[], random: () => number = Math.random): readonly T[] {
  const shuffled = [...items];

  for (let index = shuffled.length - 1; index > 0; index--) {
    const swapWith = Math.floor(random() * (index + 1));
    // Both indices are within the array by construction, so the reads cannot be out of range.
    const current = shuffled[index] as T;
    shuffled[index] = shuffled[swapWith] as T;
    shuffled[swapWith] = current;
  }

  return shuffled;
}
