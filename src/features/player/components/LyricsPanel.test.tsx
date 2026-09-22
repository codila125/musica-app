import { describe, expect, it } from 'bun:test';

import { lyricsPanelHeight } from './LyricsPanel';

describe('lyricsPanelHeight', () => {
  it('uses the measured height for short lyrics', () => {
    // Given lyrics that fit below the panel limit
    const measuredHeight = 144;

    // When the panel height is calculated
    const height = lyricsPanelHeight(measuredHeight);

    // Then the panel fits the lyrics without extra scrolling space
    expect(height).toBe(144);
  });

  it('caps long lyrics at the scrollable panel limit', () => {
    // Given lyrics taller than the player should grow
    const measuredHeight = 640;

    // When the panel height is calculated
    const height = lyricsPanelHeight(measuredHeight);

    // Then the lyrics remain inside the player and can scroll
    expect(height).toBe(280);
  });
});
