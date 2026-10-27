import { shuffle } from './shuffle';

type SampleOptions = {
  readonly count: number;
  readonly excludedId: string | null;
  readonly random?: () => number;
};

/** Up to `count` items in random order, leaving out `excludedId`. */
export function sampleRandom<T extends { readonly id: string }>(
  items: readonly T[],
  { count, excludedId, random = Math.random }: SampleOptions,
): readonly T[] {
  const candidates = items.filter((item) => item.id !== excludedId);
  return shuffle(candidates, random).slice(0, count);
}
