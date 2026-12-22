import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { notifySourceAvailabilityChanged } from '@/shared/source-availability-events';
import type { Track } from '@/shared/types/track';
import { fetchLyricsForTrack, parseLyricsResponse } from './lyrics';

const BY_ID_URI = 'https://host/rest/getLyricsBySongId.view?u=me&id=s1&title=One&artist=Two';
const BY_TITLE_URI = 'https://host/rest/getLyrics.view?u=me&id=s1&title=One&artist=Two';
const originalFetch = globalThis.fetch;

beforeEach(() => notifySourceAvailabilityChanged());

afterEach(() => {
  globalThis.fetch = originalFetch;
});

/** An untitled track never reaches LRCLIB, so only server requests are made. */
const TRACK: Track = {
  id: 's1',
  uri: 'https://host/rest/stream.view?id=s1',
  title: '',
  durationMs: 1000,
  lyricsUri: BY_ID_URI,
};

function subsonicPayload(body: object): object {
  return { 'subsonic-response': { status: 'ok', ...body } };
}

function structuredPayload(...structuredLyrics: readonly object[]): object {
  return subsonicPayload({ lyricsList: { structuredLyrics } });
}

function serve(answer: (url: string) => object | null): string[] {
  const requestedUrls: string[] = [];
  globalThis.fetch = Object.assign(
    async (input: RequestInfo | URL) => {
      requestedUrls.push(String(input));
      const body = answer(String(input));
      return body === null ? new Response('', { status: 404 }) : Response.json(body);
    },
    { preconnect: originalFetch.preconnect },
  );
  return requestedUrls;
}

describe('structured Subsonic lyrics', () => {
  it('keeps line timings, preferring synced lyrics over plain ones', () => {
    // Given a song with plain and synced lyrics
    const payload = structuredPayload(
      { lang: 'und', synced: false, line: [{ value: 'Plain line' }] },
      {
        lang: 'eng',
        synced: true,
        line: [
          { start: 0, value: 'First line' },
          { start: 62_500, value: 'Second line' },
        ],
      },
    );

    // When the lyrics response is parsed
    const lyrics = parseLyricsResponse(payload);

    // Then each line keeps the moment it is sung
    expect(lyrics).toBe('[00:00.000] First line\n[01:02.500] Second line');
  });

  it('shifts timings by the offset, where positive means sooner', () => {
    // Given lyrics that should appear 300 milliseconds sooner
    const payload = structuredPayload({
      synced: true,
      offset: 300,
      line: [
        { start: 100, value: 'First line' },
        { start: 2000, value: 'Second line' },
      ],
    });

    // When the lyrics response is parsed
    const lyrics = parseLyricsResponse(payload);

    // Then lines move earlier, but never before the song starts
    expect(lyrics).toBe('[00:00.000] First line\n[00:01.700] Second line');
  });

  it('reads unsynced lyrics as plain text', () => {
    // Given lyrics without timings
    const payload = structuredPayload({
      synced: false,
      line: [{ value: 'First line' }, { value: 'Second line' }],
    });

    // When the lyrics response is parsed
    const lyrics = parseLyricsResponse(payload);

    // Then the lines are plain
    expect(lyrics).toBe('First line\nSecond line');
  });

  it('treats timed lines without any words as missing', () => {
    // Given synced lyrics that are all pauses
    const payload = structuredPayload({ synced: true, line: [{ start: 0, value: '' }] });

    // When the lyrics response is parsed
    const lyrics = parseLyricsResponse(payload);

    // Then other sources can still be tried
    expect(lyrics).toBeNull();
  });
});

describe('Subsonic servers without timed lyrics', () => {
  it('asks the older endpoint when the server does not know the new one', async () => {
    // Given a server that only offers lyrics by title
    const requestedUrls = serve((url) =>
      url === BY_TITLE_URI ? subsonicPayload({ lyrics: { value: 'Plain line' } }) : null,
    );

    // When lyrics are fetched
    const lyrics = await fetchLyricsForTrack(TRACK);

    // Then the plain lyrics are still found
    expect(lyrics).toBe('Plain line');
    expect(requestedUrls).toEqual([BY_ID_URI, BY_TITLE_URI]);
  });

  it('does not ask twice when the server says the song has no lyrics', async () => {
    // Given a server that supports timed lyrics but has none for the song
    const requestedUrls = serve(() => subsonicPayload({ lyricsList: {} }));

    // When lyrics are fetched
    const lyrics = await fetchLyricsForTrack(TRACK);

    // Then its answer is final
    expect(lyrics).toBeNull();
    expect(requestedUrls).toEqual([BY_ID_URI]);
  });

  it('gives a stalled server one waiting time, not two', async () => {
    // Given a server that uses up the whole wait on the first request
    let now = 0;
    const clock = spyOn(Date, 'now').mockImplementation(() => now);
    const requestedUrls = serve(() => {
      now += 10_000;
      return null;
    });

    // When lyrics are fetched
    await fetchLyricsForTrack(TRACK);
    clock.mockRestore();

    // Then the older endpoint is not waited for as well
    expect(requestedUrls).toEqual([BY_ID_URI]);
  });
});
