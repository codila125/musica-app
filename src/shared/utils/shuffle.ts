/**
 * A shuffled copy of `items`, using a Fisher-Yates pass. `random` is injected
 * so the order can be pinned in tests.
 */
export function shuffle<T>(items: readonly T[], random: () => number = Math.random): readonly T[] {
  const shuffled = [...items];

  for (let index = shuffled.length - 1; index > 0; index--) {
    const swapWith = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[swapWith]] = [shuffled[swapWith], shuffled[index]];
  }

  return shuffled;
}
