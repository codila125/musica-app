import { describe, expect, it } from 'bun:test';

import { rimAngleFor, rimPointAt, rimRadius } from './horizon';

describe('rimRadius', () => {
  it('grows with the width the rim spans', () => {
    // Given a phone and a tablet width

    // When the radius is worked out for both
    const radii = [rimRadius(400), rimRadius(800)];

    // Then the curve keeps its shape
    expect(radii[1]).toBeCloseTo((radii[0] ?? 0) * 2);
  });
});

describe('rimPointAt', () => {
  it('is the top of the curve at a zero angle', () => {
    // Given a rim

    // When the point straight up is asked for
    const point = rimPointAt(0, 500);

    // Then it sits at the top
    expect(point).toEqual({ offset: 0, drop: 0, angle: 0 });
  });

  it('falls away towards the edges', () => {
    // Given a point off to one side
    const angle = rimAngleFor(150, 500);

    // When its position is worked out
    const point = rimPointAt(angle, 500);

    // Then it keeps its sideways distance and drops below the top
    expect(point.offset).toBeCloseTo(150);
    expect(point.drop).toBeGreaterThan(20);
  });
});

describe('rimAngleFor', () => {
  it('stops at a quarter turn for offsets past the circle', () => {
    // Given an offset wider than the record

    // When its angle is worked out
    const angle = rimAngleFor(900, 500);

    // Then it is the edge of the circle
    expect(angle).toBeCloseTo(Math.PI / 2);
  });
});
