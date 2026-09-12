import { describe, expect, it } from 'bun:test';

import type { Track } from '@/shared/types/track';

import { shuffleTracks } from './shuffle.service';

function makeQueue(ids: readonly string[]): readonly Track[] {
  return ids.map((id) => ({ id, uri: `file:///${id}.mp3`, title: id, durationMs: 1000 }));
}

/**
 * Always picks the first candidate, so the shuffle is fully deterministic.
 * Picking the *last* candidate would swap each element with itself, leaving
 * the order unchanged — useless for asserting that a reorder happened.
 */
const pickFirst = () => 0;

describe('shuffleTracks', () => {
  it('keeps every track from the original queue', () => {
    // Given a queue of tracks
    const queue = makeQueue(['a', 'b', 'c', 'd']);

    // When it is shuffled
    const shuffled = shuffleTracks(queue, pickFirst);

    // Then the same tracks are present
    expect([...shuffled].map((track) => track.id).sort()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('reorders the queue', () => {
    // Given a queue whose order is known
    const queue = makeQueue(['a', 'b', 'c']);

    // When it is shuffled with a pinned random source
    const shuffled = shuffleTracks(queue, pickFirst);

    // Then it lands on the permutation that source produces
    expect(shuffled.map((track) => track.id)).toEqual(['b', 'c', 'a']);
  });

  it('leaves the original queue untouched', () => {
    // Given a queue held elsewhere
    const queue = makeQueue(['a', 'b', 'c']);

    // When it is shuffled
    shuffleTracks(queue, pickFirst);

    // Then the caller's queue keeps its order
    expect(queue.map((track) => track.id)).toEqual(['a', 'b', 'c']);
  });

  it('handles an empty queue', () => {
    // Given nothing to shuffle
    const queue = makeQueue([]);

    // When it is shuffled
    const shuffled = shuffleTracks(queue, pickFirst);

    // Then the result is empty
    expect(shuffled).toEqual([]);
  });
});
