import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { notifySourceAvailabilityChanged } from '@/shared/source-availability-events';
import type { Track } from '@/shared/types/track';
import { fetchLyricsForTrack, parseLyricsResponse } from './lyrics';

beforeEach(() => notifySourceAvailabilityChanged());

const originalFetch = globalThis.fetch;
let restoreWarn = () => {};

afterEach(() => {
  globalThis.fetch = originalFetch;
  restoreWarn();
});

function makeTrack(overrides: Partial<Track> = {}): Track {
  return {
    id: 'track-1',
    uri: 'https://example.com/track.mp3',
    title: 'Track One',
    artist: 'Artist One',
    durationMs: 181_000,
    ...overrides,
  };
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

function stubFetch(responses: Response[]): string[] {
  const requestedUrls: string[] = [];
  globalThis.fetch = Object.assign(
    async (input: RequestInfo | URL) => {
      requestedUrls.push(String(input));
      return responses.shift() ?? new Response('', { status: 404 });
    },
    { preconnect: originalFetch.preconnect },
  );
  return requestedUrls;
}

function captureWarnings(): unknown[][] {
  const warnings: unknown[][] = [];
  const warnSpy = spyOn(console, 'warn').mockImplementation((...args: unknown[]) => {
    warnings.push(args);
  });
  restoreWarn = () => warnSpy.mockRestore();
  return warnings;
}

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

  it('keeps the blank lines between Jellyfin verses', () => {
    // Given a Jellyfin lyrics response with an empty line between verses
    const payload = {
      Lyrics: [{ Text: 'Verse one' }, { Text: '' }, { Text: 'Verse two' }],
    };

    // When the lyrics response is parsed
    const lyrics = parseLyricsResponse(payload);

    // Then the verse break survives
    expect(lyrics).toBe('Verse one\n\nVerse two');
  });

  it('keeps the timings of synced Jellyfin lyrics', () => {
    // Given Jellyfin lyrics whose lines carry start times in 100-nanosecond ticks
    const payload = {
      Lyrics: [
        { Text: 'First line', Start: 15_000_000 },
        { Text: 'Second line', Start: 620_000_000 },
      ],
    };

    // When the lyrics response is parsed
    const lyrics = parseLyricsResponse(payload);

    // Then each line keeps the moment it is sung
    expect(lyrics).toBe('[00:01.500] First line\n[01:02.000] Second line');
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

  it('returns plain-text responses as they are', () => {
    // Given a server that answers with plain text

    // When the lyrics response is parsed
    const lyrics = parseLyricsResponse('  Plain line\n');

    // Then the trimmed text is returned
    expect(lyrics).toBe('Plain line');
  });
});

describe('fetchLyricsForTrack', () => {
  it('returns null when no source has lyrics', async () => {
    // Given a server and LRCLIB that both have nothing
    stubFetch([new Response('', { status: 404 }), jsonResponse([])]);

    // When lyrics are fetched for the track
    const lyrics = await fetchLyricsForTrack(
      makeTrack({ lyricsUri: 'https://example.com/lyrics' }),
    );

    // Then the player can show its missing-lyrics state
    expect(lyrics).toBeNull();
  });

  it('keeps server lyrics when the source endpoint has them', async () => {
    // Given a track whose server endpoint returns lyrics
    const requestedUrls = stubFetch([jsonResponse({ Lyrics: [{ Text: 'Server line' }] })]);

    // When lyrics are fetched for the track
    const lyrics = await fetchLyricsForTrack(
      makeTrack({ lyricsUri: 'https://example.com/lyrics' }),
    );

    // Then the server result is returned without a backup request
    expect(lyrics).toBe('Server line');
    expect(requestedUrls).toEqual(['https://example.com/lyrics']);
  });

  it('warns without leaking credentials when the server rejects the request', async () => {
    // Given a server that rejects the lyrics request
    const warnings = captureWarnings();
    stubFetch([new Response('', { status: 401 }), jsonResponse([])]);

    // When lyrics are fetched for the track
    await fetchLyricsForTrack(
      makeTrack({ lyricsUri: 'https://example.com/Audio/a1/Lyrics?ApiKey=secret' }),
    );

    // Then the failure is reported with its status and without the query string
    expect(warnings).toEqual([
      ['Lyrics request to https://example.com/Audio/a1/Lyrics failed with status 401'],
    ]);
  });

  it('stays quiet when the server simply has no lyrics', async () => {
    // Given a server that answers not found
    const warnings = captureWarnings();
    stubFetch([new Response('', { status: 404 }), jsonResponse([])]);

    // When lyrics are fetched for the track
    await fetchLyricsForTrack(makeTrack({ lyricsUri: 'https://example.com/lyrics' }));

    // Then nothing is reported
    expect(warnings).toEqual([]);
  });

  it('warns when a Subsonic server reports a failure', async () => {
    // Given a Subsonic server that rejects the credentials
    const warnings = captureWarnings();
    stubFetch([
      jsonResponse({
        'subsonic-response': {
          status: 'failed',
          error: { code: 40, message: 'Wrong username or password' },
        },
      }),
      jsonResponse([]),
    ]);

    // When lyrics are fetched for the track
    await fetchLyricsForTrack(
      makeTrack({ lyricsUri: 'https://example.com/rest/getLyrics.view?t=secret' }),
    );

    // Then the server's error is reported without the query string
    expect(warnings).toEqual([
      [
        'Lyrics request to https://example.com/rest/getLyrics.view failed: Wrong username or password',
      ],
    ]);
  });

  it('stays quiet when a Subsonic server has no lyrics for the song', async () => {
    // Given a Subsonic server answering with its data-not-found error
    const warnings = captureWarnings();
    stubFetch([
      jsonResponse({
        'subsonic-response': { status: 'failed', error: { code: 70, message: 'Not found' } },
      }),
      jsonResponse([]),
    ]);

    // When lyrics are fetched for the track
    await fetchLyricsForTrack(makeTrack({ lyricsUri: 'https://example.com/rest/getLyrics.view' }));

    // Then nothing is reported
    expect(warnings).toEqual([]);
  });

  it('searches LRCLIB once by title and lead artist when the server has no lyrics', async () => {
    // Given a source endpoint with no result followed by an LRCLIB match
    let lrclibClient = '';
    const requestedUrls: string[] = [];
    const responses = [
      new Response('', { status: 404 }),
      jsonResponse([
        { trackName: 'Track One', artistName: 'Artist One', duration: 181, plainLyrics: 'Backup' },
      ]),
    ];
    globalThis.fetch = Object.assign(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        requestedUrls.push(String(input));
        lrclibClient = new Headers(init?.headers).get('Lrclib-Client') ?? lrclibClient;
        return responses.shift() ?? new Response('', { status: 500 });
      },
      { preconnect: originalFetch.preconnect },
    );

    // When lyrics are fetched for the track
    const lyrics = await fetchLyricsForTrack(
      makeTrack({ artist: 'Artist One, Guest', lyricsUri: 'https://example.com/lyrics' }),
    );

    // Then a single LRCLIB search supplies the lyrics with the required client identity
    expect(lyrics).toBe('Backup');
    expect(requestedUrls).toEqual([
      'https://example.com/lyrics',
      'https://lrclib.net/api/search?track_name=Track+One&artist_name=Artist+One',
    ]);
    expect(lrclibClient).toBe('Musica/1.0.0');
  });

  it('identifies itself to LRCLIB with its own user agent', async () => {
    // Given a fetch that records the user agent of each request
    let userAgent = '';
    globalThis.fetch = Object.assign(
      async (_input: RequestInfo | URL, init?: RequestInit) => {
        userAgent = new Headers(init?.headers).get('User-Agent') ?? '';
        return jsonResponse([]);
      },
      { preconnect: originalFetch.preconnect },
    );

    // When lyrics are fetched for a track with no server lyrics
    await fetchLyricsForTrack(makeTrack());

    // Then LRCLIB sees the app instead of the platform's default HTTP client
    expect(userAgent).toBe('Musica/1.0.0');
  });

  it('accepts an LRCLIB result that shares one artist with the track', async () => {
    // Given a track with an extra artist not present in LRCLIB
    stubFetch([
      jsonResponse([
        {
          trackName: 'Paniyon Sa',
          artistName: 'Atif Aslam, Tulsi Kumar',
          duration: 236,
          plainLyrics: 'Matched backup',
        },
      ]),
    ]);

    // When lyrics are fetched for the track
    const lyrics = await fetchLyricsForTrack(
      makeTrack({
        title: 'Paniyon Sa',
        artist: 'Atif Aslam, Tulsi Kumar, Extra Artist',
        durationMs: 236_000,
      }),
    );

    // Then one shared artist is enough to accept the LRCLIB lyrics
    expect(lyrics).toBe('Matched backup');
  });

  it('rejects LRCLIB lyrics when no artist matches', async () => {
    // Given LRCLIB results for a different artist
    stubFetch([
      jsonResponse([
        { trackName: 'Track One', artistName: 'Other', duration: 181, plainLyrics: 'Wrong' },
      ]),
    ]);

    // When lyrics are fetched for the track
    const lyrics = await fetchLyricsForTrack(makeTrack());

    // Then lyrics for an unrelated artist are not accepted
    expect(lyrics).toBeNull();
  });

  it('prefers LRCLIB lyrics that carry timings', async () => {
    // Given two LRCLIB matches where only the second is synced
    const match = { trackName: 'Track One', artistName: 'Artist One', duration: 181 };
    stubFetch([
      jsonResponse([
        { ...match, plainLyrics: 'First line', syncedLyrics: null },
        { ...match, plainLyrics: 'First line', syncedLyrics: '[00:01.00] First line' },
      ]),
    ]);

    // When lyrics are fetched for the track
    const lyrics = await fetchLyricsForTrack(makeTrack());

    // Then the timings are kept for the player to follow
    expect(lyrics).toBe('[00:01.00] First line');
  });

  it('uses LRCLIB title search without artist metadata', async () => {
    // Given a local track whose title-only LRCLIB search finds an exact match
    const requestedUrls = stubFetch([
      jsonResponse([{ trackName: 'Track One', duration: 181, plainLyrics: 'Local backup' }]),
    ]);

    // When lyrics are fetched for the track
    const lyrics = await fetchLyricsForTrack(
      makeTrack({ uri: 'file:///music/track.mp3', artist: undefined }),
    );

    // Then the exact local match supplies the fallback lyrics
    expect(lyrics).toBe('Local backup');
    expect(requestedUrls).toEqual(['https://lrclib.net/api/search?track_name=Track+One']);
  });
});
