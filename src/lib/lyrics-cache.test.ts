import { afterEach, describe, expect, it } from 'bun:test';
import { fetchLyricsForTrack } from './lyrics';

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('lyrics request lifetime', () => {
  it('reuses lyrics when a song is revisited', async () => {
    // Given a track with server lyrics
    const track = {
      id: 'cache-lyrics',
      title: 'Cached',
      uri: 'https://host/cached.mp3',
      durationMs: 1000,
      lyricsUri: 'https://host/cached-lyrics',
    };
    let requests = 0;
    globalThis.fetch = Object.assign(
      async () => {
        requests += 1;
        return new Response('Saved lyric');
      },
      { preconnect: originalFetch.preconnect },
    );

    // When the same lyrics are requested twice
    await fetchLyricsForTrack(track);
    await fetchLyricsForTrack(track);

    // Then the source is contacted only once
    expect(requests).toBe(1);
  });

  it('cancels abandoned lyrics requests', async () => {
    // Given a pending lyrics request
    const controller = new AbortController();
    let networkSignal: AbortSignal | null | undefined;
    globalThis.fetch = Object.assign(
      async (_input: RequestInfo | URL, options?: RequestInit) => {
        networkSignal = options?.signal;
        return new Promise<Response>(() => {});
      },
      { preconnect: originalFetch.preconnect },
    );
    const request = fetchLyricsForTrack(
      {
        id: 'cancel-lyrics',
        title: 'Cancel',
        uri: 'https://host/cancel.mp3',
        durationMs: 1000,
        lyricsUri: 'https://host/cancel-lyrics',
      },
      { signal: controller.signal },
    );

    // When the panel closes
    controller.abort();

    // Then the lookup stops and the caller completes quietly
    expect(networkSignal?.aborted).toBe(true);
    expect(await request).toBeNull();
  });
});

describe('shared and missing lyrics', () => {
  it('retries every source when a song previously had no lyrics', async () => {
    // Given a song with no lyrics at any source
    const track = {
      id: 'missing-cache',
      title: 'Missing',
      uri: 'https://host/missing.mp3',
      durationMs: 1000,
      lyricsUri: 'https://host/missing-lyrics',
    };
    let requests = 0;
    globalThis.fetch = Object.assign(
      async () => {
        requests += 1;
        return new Response('', { status: 404 });
      },
      { preconnect: originalFetch.preconnect },
    );

    // When the user revisits the same song
    await fetchLyricsForTrack(track);
    await fetchLyricsForTrack(track);

    // Then the server and title fallback are each contacted on both lookups
    expect(requests).toBe(4);
  });

  it('keeps a shared lookup running when only one consumer cancels', async () => {
    // Given the lyrics panel and offline save share a slow lookup
    const track = {
      id: 'shared-cache',
      title: 'Shared',
      uri: 'https://host/shared.mp3',
      durationMs: 1000,
      lyricsUri: 'https://host/shared-lyrics',
    };
    const controller = new AbortController();
    let complete: (response: Response) => void = () => {};
    let requests = 0;
    globalThis.fetch = Object.assign(
      async () => {
        requests += 1;
        return new Promise<Response>((resolve) => {
          complete = resolve;
        });
      },
      { preconnect: originalFetch.preconnect },
    );
    const panel = fetchLyricsForTrack(track, { signal: controller.signal });
    const saved = fetchLyricsForTrack(track);

    // When the panel closes but the save still needs lyrics
    controller.abort();
    complete(new Response('Shared lyric'));

    // Then the remaining caller receives the same transfer's result
    expect(await panel).toBeNull();
    expect(await saved).toBe('Shared lyric');
    expect(requests).toBe(1);
  });
});
