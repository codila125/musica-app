import { describe, expect, it } from 'bun:test';

import { followOffset } from './follow-offset';

describe('followOffset', () => {
  it('holds a line a little above the middle of the lyrics', () => {
    // Given a line 600 down, in 500 of room

    // When it starts being sung
    const offset = followOffset(600, 500);

    // Then it is shown between the top and the middle
    expect(600 - offset).toBeGreaterThan(150);
    expect(600 - offset).toBeLessThan(250);
  });

  it('does not scroll above the first line', () => {
    // Given the first line

    // When it starts being sung
    const offset = followOffset(20, 500);

    // Then the lyrics stay at the top
    expect(offset).toBe(0);
  });
});
