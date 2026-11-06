import { describe, expect, it } from 'bun:test';
import { waitFor } from '@testing-library/react';
import type { Track } from '@/shared/types/track';
import {
  mockFileSystem,
  resetFileSystem,
  trackCache,
  trackCacheTestState,
} from './track-cache.test-support';

await mockFileSystem();

function makeTrack(id: string): Track {
  return {
    id,
    uri: `https://example.com/${id}.mp3`,
    title: id,
    durationMs: 1000,
    lyrics: 'Lyrics',
  };
}

describe('shared audio transfers', () => {
  it('queues offline saves when two transfers are already running', async () => {
    // Given two slow offline downloads
    resetFileSystem();
    trackCacheTestState.holdDownload = true;
    const first = trackCache.downloadTrack(makeTrack('first'));
    const second = trackCache.downloadTrack(makeTrack('second'));

    // When a third save is requested
    const third = trackCache.downloadTrack(makeTrack('third'));
    const initialTransfers = trackCacheTestState.activeDownloads;
    trackCacheTestState.holdDownload = false;
    trackCacheTestState.pendingDownloads.get('https://example.com/first.mp3')?.();
    trackCacheTestState.pendingDownloads.get('https://example.com/second.mp3')?.();
    trackCacheTestState.pendingDownloads.get('https://example.com/third.mp3')?.();
    await Promise.all([first, second, third]);

    // Then it waits for a slot instead of exceeding the shared limit
    expect(initialTransfers).toBe(2);
    expect(trackCacheTestState.peakActiveDownloads).toBe(2);
  });

  it('keeps one shared transfer alive when an offline save adopts a prefetch', async () => {
    // Given an in-progress prefetch
    resetFileSystem();
    trackCacheTestState.holdDownload = true;
    const controller = new AbortController();
    const track = makeTrack('adopted');
    const prefetch = trackCache.cacheTrack(track, { signal: controller.signal });

    // When a user saves it and speculative work is cancelled
    const saved = trackCache.downloadTrack(track);
    controller.abort();
    trackCacheTestState.holdDownload = false;
    trackCacheTestState.releaseDownload?.();
    await Promise.all([prefetch, saved]);
    await waitFor(() => expect(trackCacheTestState.activeDownloads).toBe(0));

    // Then the offline copy survives using only one network transfer
    expect(trackCacheTestState.downloadCalls).toBe(1);
    expect(trackCache.getDownloadedTracks()).toMatchObject([track]);
  });
});

describe('bounded playback cache', () => {
  it('retains recently played audio when it fits the byte budget', async () => {
    // Given a completed prefetch
    resetFileSystem();
    const track = makeTrack('recent');
    await trackCache.cacheTrack(track);

    // When it leaves the lookahead queue
    trackCache.pruneCache([]);

    // Then going back can reuse the cached audio
    expect(trackCache.cachedUri(track)).not.toBeNull();
  });
});

describe('queued transfer lifetime', () => {
  it('never starts a queued prefetch after cancellation', async () => {
    // Given two active saves keep the transfer pool busy
    resetFileSystem();
    trackCacheTestState.holdDownload = true;
    const first = trackCache.downloadTrack(makeTrack('busy-first'));
    const second = trackCache.downloadTrack(makeTrack('busy-second'));
    const controller = new AbortController();
    const speculative = trackCache.cacheTrack(makeTrack('cancel-queued'), {
      signal: controller.signal,
    });

    // When the queued prefetch is cancelled and the saves finish
    controller.abort();
    trackCacheTestState.holdDownload = false;
    trackCacheTestState.pendingDownloads.get('https://example.com/busy-first.mp3')?.();
    trackCacheTestState.pendingDownloads.get('https://example.com/busy-second.mp3')?.();
    await Promise.all([first, second, speculative]);

    // Then only the two requested offline saves used the network
    expect(trackCacheTestState.requestedUrls).toEqual([
      'https://example.com/busy-first.mp3',
      'https://example.com/busy-second.mp3',
    ]);
  });
});
