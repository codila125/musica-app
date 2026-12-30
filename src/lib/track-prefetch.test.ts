import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { waitFor } from '@testing-library/react';
import type { Track } from '@/shared/types/track';
import {
  mockFileSystem,
  originalFetch,
  resetFileSystem,
  trackCache,
  trackCacheTestState,
} from './track-cache.test-support';

await mockFileSystem();

const { createTrackPrefetcher } = await import('./track-prefetch');

function makeTrack(id: string): Track {
  return { id, uri: `https://example.com/${id}.mp3`, title: id, durationMs: 1, lyrics: 'Lyrics' };
}

afterEach(() => {
  resetFileSystem();
  globalThis.fetch = originalFetch;
});

describe('prefetch cancellation', () => {
  it('downloads with React Native signals that have no throwIfAborted method', async () => {
    // Given the AbortSignal surface supplied by React Native
    resetFileSystem();
    const controller = new AbortController();
    Object.defineProperty(controller.signal, 'throwIfAborted', { value: undefined });
    const track = makeTrack('native-signal');

    // When a non-aborted transfer completes
    const result = await trackCache.cacheTrack(track, { signal: controller.signal });

    // Then the missing optional browser API does not prevent caching
    expect(result).not.toBeNull();
    expect(trackCache.cachedUri(track)).toBe(result);
  });

  it('leaves explicit offline downloads running when prefetching stops', async () => {
    // Given a user download alongside a speculative prefetch
    resetFileSystem();
    trackCacheTestState.holdDownload = true;
    const savedTrack = makeTrack('saved');
    const saved = trackCache.downloadTrack(savedTrack);
    const prefetcher = createTrackPrefetcher();
    prefetcher.update(makeTrack('current'), [makeTrack('ahead')]);

    // When playback stops and the user download completes
    prefetcher.stop();
    trackCacheTestState.pendingDownloads.get(savedTrack.uri)?.();
    await saved;
    await waitFor(() => expect(trackCacheTestState.activeDownloads).toBe(0));

    // Then the user's download is retained
    expect(trackCache.getDownloadedTracks()).toMatchObject([savedTrack]);
  });

  it('resumes wanted work when a rapid skip returns to a cancelled track', async () => {
    // Given two prefetches that have just been cancelled
    resetFileSystem();
    trackCacheTestState.holdDownload = true;
    const prefetcher = createTrackPrefetcher();
    const current = makeTrack('current');
    const first = makeTrack('a');
    const second = makeTrack('b');
    prefetcher.update(current, [first, second]);
    prefetcher.update(current, [makeTrack('c')]);

    // When the user immediately returns to the original upcoming tracks
    prefetcher.update(current, [second, first]);
    await waitFor(() => expect(trackCacheTestState.requestedUrls).toHaveLength(4));
    prefetcher.stop();
    await waitFor(() => expect(trackCacheTestState.activeDownloads).toBe(0));

    // Then both wanted downloads restart without exceeding the limit
    expect(trackCacheTestState.requestedUrls).toEqual([
      first.uri,
      second.uri,
      first.uri,
      second.uri,
    ]);
    expect(trackCacheTestState.peakActiveDownloads).toBe(2);
  });

  it('limits transfers to two and replaces obsolete work after rapid skips', async () => {
    // Given two active prefetches and one waiting track
    resetFileSystem();
    trackCacheTestState.holdDownload = true;
    const prefetcher = createTrackPrefetcher();
    const current = makeTrack('current');
    prefetcher.update(current, [makeTrack('a'), makeTrack('b'), makeTrack('queued')]);
    expect(trackCacheTestState.activeDownloads).toBe(2);

    // When playback skips to another part of the queue
    prefetcher.update(current, [makeTrack('c'), makeTrack('d')]);
    await waitFor(() => expect(trackCacheTestState.requestedUrls).toHaveLength(4));
    prefetcher.stop();
    await waitFor(() => expect(trackCacheTestState.activeDownloads).toBe(0));

    // Then obsolete queued work never starts and concurrency stays bounded
    expect(trackCacheTestState.requestedUrls).toEqual([
      'https://example.com/a.mp3',
      'https://example.com/b.mp3',
      'https://example.com/c.mp3',
      'https://example.com/d.mp3',
    ]);
    expect(trackCacheTestState.peakActiveDownloads).toBe(2);
    expect(trackCache.getTrackCacheStats().trackCount).toBe(0);
  });

  it('cancels a transfer and removes partial audio without reporting a failure', async () => {
    // Given an in-flight prefetch
    resetFileSystem();
    trackCacheTestState.holdDownload = true;
    const controller = new AbortController();
    const track = makeTrack('cancel');
    const warning = spyOn(console, 'warn').mockImplementation(() => {});
    const download = trackCache.cacheTrack(track, { signal: controller.signal });

    // When its queue is abandoned
    controller.abort();
    trackCacheTestState.releaseDownload?.();
    const result = await download;

    // Then no partial track is published and intentional cancellation stays quiet
    expect(result).toBeNull();
    expect(trackCache.cachedUri(track)).toBeNull();
    expect(trackCacheTestState.activeDownloads).toBe(0);
    expect(warning).not.toHaveBeenCalled();
    warning.mockRestore();
  });
});
