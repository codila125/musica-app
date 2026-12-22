import { describe, expect, it } from 'bun:test';

import { ringTurnsFor } from './progress-ring';

describe('ringTurnsFor', () => {
  it('fills the right half before the left', () => {
    // Given a song a quarter of the way through

    // When the ring is drawn
    const turns = ringTurnsFor(0.25);

    // Then only the right half has turned
    expect(turns).toEqual({ right: 90, left: 0 });
  });

  it('keeps the right half full while the left one fills', () => {
    // Given a song three quarters of the way through

    // When the ring is drawn
    const turns = ringTurnsFor(0.75);

    // Then the left half is half full
    expect(turns).toEqual({ right: 180, left: 90 });
  });

  it('closes at the end', () => {
    // Given a finished song

    // When the ring is drawn
    const turns = ringTurnsFor(1);

    // Then both halves are full
    expect(turns).toEqual({ right: 180, left: 180 });
  });
});
