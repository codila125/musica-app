import { describe, expect, it } from 'bun:test';

import { placeDraggedRow } from './queue-drag';

describe('placeDraggedRow', () => {
  it('keeps its place until the finger is past half a row', () => {
    // Given the second of five rows

    // When it is dragged less than half a row
    const placement = placeDraggedRow({ originIndex: 1, distance: 24, count: 5 });

    // Then it only shifts
    expect(placement).toEqual({ index: 1, offset: 24 });
  });

  it('takes the next place and keeps following the finger', () => {
    // Given the second of five rows

    // When it is dragged a little more than one row
    const placement = placeDraggedRow({ originIndex: 1, distance: 70, count: 5 });

    // Then it has moved one place, with the rest left over
    expect(placement).toEqual({ index: 2, offset: 8 });
  });

  it('stops at the ends of the queue', () => {
    // Given the second of three rows

    // When it is dragged far past each end
    const indexes = [-900, 900].map(
      (distance) => placeDraggedRow({ originIndex: 1, distance, count: 3 }).index,
    );

    // Then it stays in the queue
    expect(indexes).toEqual([0, 2]);
  });
});
