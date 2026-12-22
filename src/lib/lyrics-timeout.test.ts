import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { notifySourceAvailabilityChanged } from '@/shared/source-availability-events';
import type { Track } from '@/shared/types/track';
import { fetchLyricsForTrack } from './lyrics';

type Timer = { readonly deadline: number; readonly callback: () => void };

const SERVER_LYRICS_URI = 'https://host/stalled/lyrics';
const originalFetch = globalThis.fetch;
const originalSetTimeout = globalThis.setTimeout;
let restoreTimers = () => {};

beforeEach(() => notifySourceAvailabilityChanged());

afterEach(() => {
  globalThis.fetch = originalFetch;
  restoreTimers();
});

function makeTrack(id: string): Track {
  return {
    id,
    title: 'Slow lyrics',
    artist: 'Slow Artist',
    uri: `https://host/${id}.mp3`,
    durationMs: 1000,
    lyricsUri: SERVER_LYRICS_URI,
  };
}

function makeFakeClock() {
  let now = 0;
  let timers = new Map<number, Timer>();
  let nextId = 1;
  const timeoutSpy = spyOn(globalThis, 'setTimeout').mockImplementation(
    Object.assign(
      (callback: TimerHandler, delay?: number) => {
        const id = nextId++;
        if (typeof callback === 'function') {
          timers.set(id, { deadline: now + (delay ?? 0), callback: () => callback() });
        }
        return id;
      },
      { __promisify__: originalSetTimeout.__promisify__ },
      // Numeric timer ids are what clearTimeout receives at runtime; Bun types model Timer objects.
    ) as unknown as typeof globalThis.setTimeout,
  );
  const clearSpy = spyOn(globalThis, 'clearTimeout').mockImplementation(((id?: number) => {
    if (id !== undefined) timers.delete(id);
  }) as typeof globalThis.clearTimeout);
  restoreTimers = () => {
    timeoutSpy.mockRestore();
    clearSpy.mockRestore();
  };
  return {
    async advanceBy(milliseconds: number) {
      now += milliseconds;
      const due = [...timers].filter(([, timer]) => timer.deadline <= now);
      timers = new Map([...timers].filter(([, timer]) => timer.deadline > now));
      for (const [, timer] of due) timer.callback();
      await new Promise((resolve) => originalSetTimeout(resolve, 0));
    },
  };
}

function makeSources() {
  const lrclibResponders: ((response: Response) => void)[] = [];
  globalThis.fetch = Object.assign(
    async (input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')), {
          once: true,
        });
        if (String(input) !== SERVER_LYRICS_URI) lrclibResponders.push(resolve);
      }),
    { preconnect: originalFetch.preconnect },
  );
  return {
    respondFromLrclib(plainLyrics: string) {
      const body = [
        { trackName: 'Slow lyrics', artistName: 'Slow Artist', duration: 1, plainLyrics },
      ];
      lrclibResponders.shift()?.(
        new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } }),
      );
    },
  };
}

describe('lyrics source timeouts', () => {
  it('falls back to LRCLIB when the server stalls', async () => {
    // Given a server that never answers and an LRCLIB match
    const clock = makeFakeClock();
    const sources = makeSources();
    const request = fetchLyricsForTrack(makeTrack('stalled-server'));

    // When the server's budget runs out and LRCLIB then responds
    await clock.advanceBy(10_000);
    sources.respondFromLrclib('Fallback lyric');

    // Then the LRCLIB lyrics are returned
    expect(await request).toBe('Fallback lyric');
  });

  it('gives LRCLIB its own full wait after a stalled server', async () => {
    // Given a server that never answers
    const clock = makeFakeClock();
    const sources = makeSources();
    const request = fetchLyricsForTrack(makeTrack('slow-lrclib'));

    // When LRCLIB answers just before its own thirty seconds elapse
    await clock.advanceBy(10_000);
    await clock.advanceBy(29_999);
    sources.respondFromLrclib('Late lyric');

    // Then the late LRCLIB lyrics still arrive
    expect(await request).toBe('Late lyric');
  });

  it('finishes when every source stalls', async () => {
    // Given a server and LRCLIB that never answer
    const clock = makeFakeClock();
    makeSources();
    const request = fetchLyricsForTrack(makeTrack('all-stalled'));

    // When each source's budget runs out in turn
    await clock.advanceBy(10_000);
    await clock.advanceBy(30_000);

    // Then the caller completes with no lyrics
    expect(await request).toBeNull();
  });

  it('does not warn when a lyrics request times out', async () => {
    // Given a server and LRCLIB that never answer
    const warnSpy = spyOn(console, 'warn').mockImplementation(() => {});
    const clock = makeFakeClock();
    makeSources();
    const request = fetchLyricsForTrack(makeTrack('timed-out'));

    // When each source's budget runs out in turn
    await clock.advanceBy(10_000);
    await clock.advanceBy(30_000);
    await request;

    // Then the timeouts are treated as an expected miss, not a failure
    expect(warnSpy).not.toHaveBeenCalled();
    warnSpy.mockRestore();
  });
});
