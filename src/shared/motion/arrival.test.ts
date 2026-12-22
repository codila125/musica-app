import { describe, expect, it } from 'bun:test';

import { arrivalShare } from './arrival';

const STEP = { start: 200, duration: 400 };

describe('arrivalShare', () => {
  it('waits for its start and stays at its end', () => {
    // Given a step from 200 to 600 ms

    // When it is read before, at the end and long after
    const shares = [0, 200, 600, 5000].map((elapsedMs) => arrivalShare(elapsedMs, STEP));

    // Then it has not begun, has not begun, and is complete from then on
    expect(shares).toEqual([0, 0, 1, 1]);
  });

  it('covers most of the way early', () => {
    // Given a step from 200 to 600 ms

    // When half its time has passed
    const share = arrivalShare(400, STEP);

    // Then it is nearly there
    expect(share).toBeGreaterThan(0.9);
  });
});
