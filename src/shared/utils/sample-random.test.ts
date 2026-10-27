import { describe, expect, it } from 'bun:test';

import { sampleRandom } from './sample-random';

/** Always swaps with the first candidate, so the shuffle is deterministic. */
const pickFirst = () => 0;

function makeItems(ids: readonly string[]): readonly { readonly id: string }[] {
  return ids.map((id) => ({ id }));
}

describe('sampleRandom', () => {
  it('returns up to the requested number of shuffled items', () => {
    // Given four items
    const items = makeItems(['a', 'b', 'c', 'd']);

    // When two are sampled with a pinned random source
    const sample = sampleRandom(items, { count: 2, excludedId: null, random: pickFirst });

    // Then the first two of the pinned shuffle are returned
    expect(sample.map((item) => item.id)).toEqual(['b', 'c']);
  });

  it('never includes the excluded item', () => {
    // Given three items where one is excluded
    const items = makeItems(['a', 'b', 'c']);

    // When all remaining items are sampled
    const sample = sampleRandom(items, { count: 3, excludedId: 'b', random: pickFirst });

    // Then the excluded item is left out
    expect(sample.map((item) => item.id).sort()).toEqual(['a', 'c']);
  });
});
