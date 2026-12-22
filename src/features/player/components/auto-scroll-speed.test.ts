import { describe, expect, it } from 'bun:test';

import { autoScrollSpeed } from './auto-scroll-speed';

const VIEWPORT = { top: 100, height: 280 };

describe('autoScrollSpeed', () => {
  it('scrolls down when the drag reaches the lower edge', () => {
    // Given a drag near the bottom of the list

    // When the speed is worked out
    const speed = autoScrollSpeed(365, VIEWPORT);

    // Then the list scrolls down
    expect(speed).toBeGreaterThan(0);
  });

  it('scrolls up when the drag reaches the upper edge', () => {
    // Given a drag near the top of the list

    // When the speed is worked out
    const speed = autoScrollSpeed(115, VIEWPORT);

    // Then the list scrolls up
    expect(speed).toBeLessThan(0);
  });

  it('stays still when the drag is away from the edges', () => {
    // Given a drag in the middle of the list

    // When the speed is worked out
    const speed = autoScrollSpeed(240, VIEWPORT);

    // Then nothing scrolls
    expect(speed).toBe(0);
  });

  it('stays still before the list has been measured', () => {
    // Given a list without a height

    // When the speed is worked out
    const speed = autoScrollSpeed(20, { top: 0, height: 0 });

    // Then nothing scrolls
    expect(speed).toBe(0);
  });

  it('is capped past either edge', () => {
    // Given drags beyond the list

    // When the speeds are worked out
    const speeds = [autoScrollSpeed(-100, VIEWPORT), autoScrollSpeed(900, VIEWPORT)];

    // Then each is the top speed
    expect(speeds).toEqual([-420, 420]);
  });
});
