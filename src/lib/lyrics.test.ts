import { afterEach, describe, expect, it } from 'bun:test';

import { fetchLyrics, parseLyricsResponse } from './lyrics';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('parseLyricsResponse', () => {
  it('turns Jellyfin lyric lines into plain text', () => {
    // Given a Jellyfin lyrics response with individual lines
    const payload = {
      Lyrics: [{ Text: 'First line' }, { Text: 'Second line' }],
    };

    // When the lyrics response is parsed
    const lyrics = parseLyricsResponse(payload);

    // Then the lines are ready for the player text view
    expect(lyrics).toBe('First line\nSecond line');
  });

  it('reads the plain value from a Subsonic lyrics response', () => {
    // Given a Subsonic lyrics response
    const payload = {
      'subsonic-response': {
        lyrics: { artist: 'Artist One', title: 'Track One', value: 'First line\nSecond line' },
      },
    };

    // When the lyrics response is parsed
    const lyrics = parseLyricsResponse(payload);

    // Then the plain lyrics are returned
    expect(lyrics).toBe('First line\nSecond line');
  });
});

describe('fetchLyrics', () => {
  it('returns null when the lyrics endpoint is unavailable', async () => {
    // Given a lyrics endpoint that returns not found
    globalThis.fetch = Object.assign(async () => new Response('', { status: 404 }), {
      preconnect: originalFetch.preconnect,
    });

    // When lyrics are fetched
    const lyrics = await fetchLyrics('https://example.com/lyrics');

    // Then the player can show its missing-lyrics state
    expect(lyrics).toBeNull();
  });
});
