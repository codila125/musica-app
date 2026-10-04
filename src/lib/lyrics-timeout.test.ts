import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import type { Track } from '@/shared/types/track';
import { fetchLyricsForTrack } from './lyrics';

const originalFetch = globalThis.fetch;
const originalSetTimeout = globalThis.setTimeout;
let restoreTimers = () => {};

afterEach(() => {
  globalThis.fetch = originalFetch;
  restoreTimers();
});

function makeSlowLookup(id: string) {
  const track: Track = {
    id,
    title: 'Slow lyrics',
    uri: `https://host/${id}.mp3`,
    durationMs: 1000,
    lyricsUri: `https://host/${id}/lyrics`,
  };
  let deadline = 0;
  let expire = () => {};
  let complete: (response: Response) => void = () => {};
  const timeoutSpy = spyOn(globalThis, 'setTimeout').mockImplementation(
    Object.assign(
      (callback: TimerHandler, delay?: number) => {
        deadline = delay ?? 0;
        expire = () => {
          if (typeof callback === 'function') callback();
        };
        return originalSetTimeout(() => {}, 0);
      },
      { __promisify__: originalSetTimeout.__promisify__ },
    ) as unknown as typeof globalThis.setTimeout,
  );
  restoreTimers = () => timeoutSpy.mockRestore();
  globalThis.fetch = Object.assign(
    async () =>
      new Promise<Response>((resolve) => {
        complete = resolve;
      }),
    { preconnect: originalFetch.preconnect },
  );
  return {
    track,
    advanceTo(milliseconds: number) {
      if (milliseconds >= deadline) expire();
    },
    respond() {
      complete(new Response('Slow lyric'));
    },
  };
}

describe('lyrics lookup timeout', () => {
  it('loads lyrics that arrive just before thirty seconds', async () => {
    // Given a lyrics source that takes nearly thirty seconds to respond
    const lookup = makeSlowLookup('slow-success');
    const request = fetchLyricsForTrack(lookup.track);

    // When the source responds before the deadline
    lookup.advanceTo(29_999);
    lookup.respond();

    // Then the lyrics are returned instead of timing out
    expect(await request).toBe('Slow lyric');
  });

  it('finishes a stalled lookup after thirty seconds', async () => {
    // Given a lyrics source that never responds
    const lookup = makeSlowLookup('slow-timeout');
    const request = fetchLyricsForTrack(lookup.track);

    // When thirty seconds have elapsed
    lookup.advanceTo(30_000);

    // Then the caller completes with no lyrics
    expect(await request).toBeNull();
  });
});
