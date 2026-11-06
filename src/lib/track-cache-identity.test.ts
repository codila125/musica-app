import { afterEach, describe, expect, it } from 'bun:test';
import { act, renderHook } from '@testing-library/react';
import type { Track } from '@/shared/types/track';
import {
  mockFileSystem,
  originalFetch,
  resetFileSystem,
  trackCache,
} from './track-cache.test-support';

await mockFileSystem();

const { useDownloads } = await import('@/features/offline/hooks/use-downloads');

function makeTrack(uri: string, id = 'same'): Track {
  return { id, uri, title: 'Song', durationMs: 1, lyrics: 'Lyrics' };
}

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('source-aware storage', () => {
  it('keeps offline files and records separate for equal IDs on different servers', async () => {
    // Given two songs sharing an ID on different servers
    resetFileSystem();
    const first = makeTrack('https://one.example/stream');
    const second = makeTrack('https://two.example/stream');

    // When both are saved and the first is removed
    const firstUri = await trackCache.downloadTrack(first);
    const secondUri = await trackCache.downloadTrack(second);
    trackCache.removeDownloadedTrack(first);

    // Then removing one cannot remove or overwrite the other
    expect(firstUri).not.toBe(secondUri);
    expect(trackCache.cachedUri(first)).toBeNull();
    expect(trackCache.cachedUri(second)).toBe(secondUri);
    expect(trackCache.getDownloadedTracks()).toMatchObject([second]);
  });

  it('does not mark another source with the same ID as downloaded', async () => {
    // Given one saved song and another source with the same ID
    resetFileSystem();
    const first = makeTrack('https://one.example/stream');
    const second = makeTrack('https://two.example/stream');
    const { result } = renderHook(() => useDownloads());

    // When only the first source is saved
    await act(async () => {
      await trackCache.downloadTrack(first);
    });

    // Then download controls distinguish the sources
    expect(result.current.isDownloaded(first)).toBe(true);
    expect(result.current.isDownloaded(second)).toBe(false);
  });

  it('keeps temporary files separate when IDs differ only in punctuation', async () => {
    // Given two IDs that shared a filename in the old cache
    resetFileSystem();
    const first = makeTrack('https://one.example/stream', 'a-b');
    const second = makeTrack('https://one.example/stream', 'a_b');

    // When both tracks are prefetched
    const firstUri = await trackCache.cacheTrack(first);
    const secondUri = await trackCache.cacheTrack(second);

    // Then each cached track has its own file
    expect(firstUri).not.toBe(secondUri);
    expect(trackCache.getTrackCacheStats().trackCount).toBe(2);
  });
});
