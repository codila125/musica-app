import { describe, expect, it } from 'bun:test';

import { albumTileSize } from './album-tile-size';

describe('albumTileSize', () => {
  it('fits two covers and the gap between the margins of a phone', () => {
    // Given a phone 411 wide

    // When two covers share a row
    const size = albumTileSize(411, 2);

    // Then they are as large as the design draws them
    expect(size).toBe(177);
  });
});
