import { describe, expect, it } from 'bun:test';

import { formatSongCount } from './format-song-count';

describe('formatSongCount', () => {
  it('uses the singular for one song', () => {
    // Given a playlist with one song
    const count = 1;

    // When the count is written out
    const words = formatSongCount(count);

    // Then it reads as one song
    expect(words).toBe('1 song');
  });

  it('uses the plural for any other count', () => {
    // Given an empty playlist and a full one
    const counts = [0, 24];

    // When the counts are written out
    const words = counts.map(formatSongCount);

    // Then both are plural
    expect(words).toEqual(['0 songs', '24 songs']);
  });
});
