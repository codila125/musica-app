import { describe, expect, it } from 'bun:test';

import { lyricsPanelAutoScrollSpeed, lyricsPanelHeight } from './LyricsPanel';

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

describe('lyricsPanelAutoScrollSpeed', () => {
  it('scrolls toward the bottom when the drag reaches the lower edge', () => {
    // Given a drag pointer near the bottom edge of the lyrics panel
    const pageY = 365;

    // When the edge scroll speed is calculated
    const speed = lyricsPanelAutoScrollSpeed(pageY, 100, 280);

    // Then it requests downward scrolling
    expect(speed).toBeGreaterThan(0);
  });

  it('scrolls toward the top when the drag reaches the upper edge', () => {
    // Given a drag pointer near the top edge of the lyrics panel
    const pageY = 115;

    // When the edge scroll speed is calculated
    const speed = lyricsPanelAutoScrollSpeed(pageY, 100, 280);

    // Then it requests upward scrolling
    expect(speed).toBeLessThan(0);
  });

  it('stays still when the drag pointer is away from the panel edges', () => {
    // Given a drag pointer in the middle of the lyrics panel
    const pageY = 240;

    // When the edge scroll speed is calculated
    const speed = lyricsPanelAutoScrollSpeed(pageY, 100, 280);

    // Then it requests no scrolling
    expect(speed).toBe(0);
  });
});
