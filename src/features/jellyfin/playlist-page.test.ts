import { afterEach, describe, expect, it } from 'bun:test';
import { fetchPlaylistTracks } from './jellyfin.client';

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('playlist pages', () => {
  it('returns the requested page without draining the playlist', async () => {
    // Given a playlist with a full first page
    let requests = 0;
    globalThis.fetch = Object.assign(
      async (input: RequestInfo | URL) => {
        requests += 1;
        const offset = Number(new URL(input.toString()).searchParams.get('startIndex'));
        return new Response(
          JSON.stringify({
            Items:
              offset === 0
                ? Array.from({ length: 50 }, (_, index) => ({
                    Id: String(index),
                    Name: String(index),
                  }))
                : [],
          }),
        );
      },
      { preconnect: originalFetch.preconnect },
    );

    // When only the first page is requested
    const page = await fetchPlaylistTracks(
      { serverUrl: 'https://host', userId: 'user', token: 'token', deviceId: 'device' },
      'playlist',
      { offset: 0, limit: 50 },
    );

    // Then one HTTP request supplies the visible page
    expect(page.ok && page.value.length).toBe(50);
    expect(requests).toBe(1);
  });
});
