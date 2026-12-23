import { describe, expect, it } from 'bun:test';
import { createRoundDrawer, extendWithRounds } from './queue.service';
import { makeQueue } from './test-helpers';

describe('createRoundDrawer', () => {
  // A random source that makes the Fisher-Yates shuffle keep the original order.
  const keepOrder = (): number => 0.99;

  it('continues a queue with a round of the other source tracks from its last track', () => {
    // Given a queue of three source tracks
    const tracks = makeQueue(['a', 'b', 'c']);
    const drawRound = createRoundDrawer(keepOrder);

    // When the round after it is drawn
    const round = drawRound(tracks, tracks);

    // Then it starts at the last track and plays every other source track
    expect(round.map((track) => track.id)).toEqual(['c', 'a', 'b']);
  });

  it('draws each round once per queue order', () => {
    // Given a round already drawn after a queue
    const tracks = makeQueue(['a', 'b', 'c']);
    const drawRound = createRoundDrawer();
    const drawn = drawRound(tracks, tracks);

    // When the round after the same queue is asked for again
    const again = drawRound(tracks, tracks);

    // Then the same round is returned
    expect(again).toBe(drawn);
  });

  it('returns the queue itself when no other source track can follow', () => {
    // Given a single-track source
    const tracks = makeQueue(['a']);
    const drawRound = createRoundDrawer(keepOrder);

    // When the round after it is drawn
    const round = drawRound(tracks, tracks);

    // Then no round follows
    expect(round).toBe(tracks);
  });
});

describe('extendWithRounds', () => {
  const keepOrder = (): number => 0.99;

  it('appends rounds drawn one after another until the queue reaches the length', () => {
    // Given a two-track queue
    const tracks = makeQueue(['a', 'b']);
    const drawRound = createRoundDrawer(keepOrder);

    // When it is extended to five tracks
    const extended = extendWithRounds(tracks, 5, (basis) => drawRound(basis, tracks));

    // Then each following round continues from the end of the one before
    expect(extended.map((track) => track.id)).toEqual(['a', 'b', 'a', 'b', 'a']);
  });

  it('stops when no round follows', () => {
    // Given a single-track queue
    const tracks = makeQueue(['a']);
    const drawRound = createRoundDrawer(keepOrder);

    // When it is extended to five tracks
    const extended = extendWithRounds(tracks, 5, (basis) => drawRound(basis, tracks));

    // Then only the queue itself remains
    expect(extended).toBe(tracks);
  });

  it('keeps a queue that already reaches the length', () => {
    // Given a three-track queue
    const tracks = makeQueue(['a', 'b', 'c']);
    const drawRound = createRoundDrawer(keepOrder);

    // When it is extended to two tracks
    const extended = extendWithRounds(tracks, 2, (basis) => drawRound(basis, tracks));

    // Then the queue is reused
    expect(extended).toBe(tracks);
  });
});
