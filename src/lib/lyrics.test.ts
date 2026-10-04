import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { notifySourceAvailabilityChanged } from '@/shared/source-availability-events';
import type { Track } from '@/shared/types/track';
import { fetchLyrics, fetchLyricsForTrack, parseLyricsResponse } from './lyrics';

beforeEach(() => notifySourceAvailabilityChanged());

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

  it('reads plain lyrics from an LRCLIB response', () => {
    // Given an LRCLIB response with plain and synced lyrics
    const payload = {
      plainLyrics: 'First line\nSecond line',
      syncedLyrics: '[00:00.00]First line',
    };

    // When the lyrics response is parsed
    const lyrics = parseLyricsResponse(payload);

    // Then plain lyrics are preferred for the player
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

describe('fetchLyricsForTrack', () => {
  it('keeps server lyrics when the source endpoint has them', async () => {
    // Given a track whose server endpoint returns lyrics
    const requestedUrls: string[] = [];
    globalThis.fetch = Object.assign(
      async (input: RequestInfo | URL) => {
        requestedUrls.push(String(input));
        return new Response(JSON.stringify({ Lyrics: [{ Text: 'Server line' }] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      },
      { preconnect: originalFetch.preconnect },
    );
    const track: Track = {
      id: 'track-1',
      uri: 'https://example.com/track.mp3',
      title: 'Track One',
      artist: 'Artist One',
      durationMs: 181_000,
      lyricsUri: 'https://example.com/lyrics',
    };

    // When lyrics are fetched for the track
    const lyrics = await fetchLyricsForTrack(track);

    // Then the server result is returned without a backup request
    expect(lyrics).toBe('Server line');
    expect(requestedUrls).toEqual(['https://example.com/lyrics']);
  });

  it('uses LRCLIB when the source endpoint has no lyrics', async () => {
    // Given a source endpoint with no result followed by an LRCLIB match
    const requestedUrls: string[] = [];
    let lrclibClient = '';
    const responses = [
      new Response('', { status: 404 }),
      new Response(JSON.stringify({ artistName: 'Artist One', plainLyrics: 'Backup line' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ];
    globalThis.fetch = Object.assign(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        requestedUrls.push(String(input));
        lrclibClient = new Headers(init?.headers).get('Lrclib-Client') ?? lrclibClient;
        return responses.shift() ?? new Response('', { status: 500 });
      },
      { preconnect: originalFetch.preconnect },
    );
    const track: Track = {
      id: 'track-1',
      uri: 'https://example.com/track.mp3',
      title: 'Track One',
      artist: 'Artist One',
      durationMs: 181_000,
      lyricsUri: 'https://example.com/lyrics',
    };

    // When lyrics are fetched for the track
    const lyrics = await fetchLyricsForTrack(track);

    // Then LRCLIB supplies the fallback lyrics with the required client identity
    expect(lyrics).toBe('Backup line');
    expect(requestedUrls).toEqual([
      'https://example.com/lyrics',
      'https://lrclib.net/api/get?track_name=Track+One&artist_name=Artist+One&duration=181',
    ]);
    expect(lrclibClient).toBe('Musica/1.0.0');
  });

  it('uses a search result when one LRCLIB artist matches', async () => {
    // Given a server track with an extra artist not present in LRCLIB
    const requestedUrls: string[] = [];
    const responses = [
      new Response('', { status: 404 }),
      new Response('', { status: 404 }),
      new Response(
        JSON.stringify([
          {
            trackName: 'Paniyon Sa',
            artistName: 'Atif Aslam, Tulsi Kumar',
            duration: 236,
            plainLyrics: 'Matched backup',
          },
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    ];
    globalThis.fetch = Object.assign(
      async (input: RequestInfo | URL) => {
        requestedUrls.push(String(input));
        return responses.shift() ?? new Response('', { status: 500 });
      },
      { preconnect: originalFetch.preconnect },
    );
    const track: Track = {
      id: 'paniyon-sa',
      uri: 'https://example.com/paniyon-sa.mp3',
      title: 'Paniyon Sa',
      artist: 'Atif Aslam, Tulsi Kumar, Extra Artist',
      durationMs: 236_000,
      lyricsUri: 'https://example.com/lyrics',
    };

    // When lyrics are fetched for the track
    const lyrics = await fetchLyricsForTrack(track);

    // Then one shared artist is enough to accept the LRCLIB lyrics
    expect(lyrics).toBe('Matched backup');
    expect(requestedUrls).toEqual([
      'https://example.com/lyrics',
      'https://lrclib.net/api/get?track_name=Paniyon+Sa&artist_name=Atif+Aslam%2C+Tulsi+Kumar%2C+Extra+Artist&duration=236',
      'https://lrclib.net/api/search?track_name=Paniyon+Sa',
    ]);
  });

  it('rejects LRCLIB lyrics when no artist matches', async () => {
    // Given a track and LRCLIB results for a different artist
    const responses = [
      new Response(JSON.stringify({ artistName: 'Other Artist', plainLyrics: 'Wrong lyrics' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
      new Response(
        JSON.stringify([
          {
            trackName: 'Track One',
            artistName: 'Other Artist',
            duration: 181,
            plainLyrics: 'Wrong lyrics',
          },
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    ];
    globalThis.fetch = Object.assign(
      async () => responses.shift() ?? new Response('', { status: 500 }),
      { preconnect: originalFetch.preconnect },
    );
    const track: Track = {
      id: 'track-1',
      uri: 'https://example.com/track.mp3',
      title: 'Track One',
      artist: 'Artist One',
      durationMs: 181_000,
    };

    // When lyrics are fetched for the track
    const lyrics = await fetchLyricsForTrack(track);

    // Then lyrics for an unrelated artist are not accepted
    expect(lyrics).toBeNull();
  });

  it('uses LRCLIB title search without artist metadata', async () => {
    // Given a local track whose title-only LRCLIB search finds an exact match
    const requestedUrls: string[] = [];
    globalThis.fetch = Object.assign(
      async (input: RequestInfo | URL) => {
        requestedUrls.push(String(input));
        return new Response(
          JSON.stringify([{ trackName: 'Track One', duration: 181, plainLyrics: 'Local backup' }]),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          },
        );
      },
      { preconnect: originalFetch.preconnect },
    );
    const track: Track = {
      id: 'track-1',
      uri: 'file:///music/track.mp3',
      title: 'Track One',
      durationMs: 181_000,
    };

    // When lyrics are fetched for the track
    const lyrics = await fetchLyricsForTrack(track);

    // Then the exact local match supplies the fallback lyrics
    expect(lyrics).toBe('Local backup');
    expect(requestedUrls).toEqual(['https://lrclib.net/api/search?track_name=Track+One']);
  });
});
