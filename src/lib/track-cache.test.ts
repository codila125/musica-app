import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { act, renderHook, waitFor } from '@testing-library/react';

import type { Track } from '@/shared/types/track';
import {
  FakeFile,
  fakeFiles,
  mockFileSystem,
  originalFetch,
  resetFileSystem,
  trackCache,
  trackCacheTestState,
} from './track-cache.test-support';

await mockFileSystem();

const {
  cacheTrack,
  cachedUri,
  clearTrackCache,
  downloadTrack,
  getDownloadedTracks,
  getTrackCacheStats,
  markCachedTrackActive,
  pruneCache,
  removeDownloadedTrack,
  subscribeToDownloadedTracks,
  subscribeToTrackCache,
} = trackCache;
const { useDownloads } = await import('@/features/offline/hooks/use-downloads');

afterEach(() => {
  globalThis.fetch = originalFetch;
});

const TRACK: Track = {
  id: 'one',
  uri: 'https://example.com/one.mp3',
  title: 'One',
  durationMs: 1,
};

const LOCAL_TRACK: Track = {
  id: 'local-one',
  uri: 'file:///music/local-one.mp3',
  title: 'Local One',
  durationMs: 1,
};

describe('cacheTrack', () => {
  it('shares one download when the same track is requested concurrently', async () => {
    // Given an uncached track requested by two callers at the same time
    resetFileSystem();

    // When both callers cache the track
    await Promise.all([cacheTrack(TRACK), cacheTrack(TRACK)]);

    // Then only one file download starts
    expect(trackCacheTestState.downloadCalls).toBe(1);
  });

  it('keeps an active partial download when pruning the cache', async () => {
    // Given a track whose download is still in progress
    resetFileSystem();
    trackCacheTestState.holdDownload = true;
    const pending = cacheTrack(TRACK);
    await Promise.resolve();

    // When the cache is pruned without keeping that track
    let partialWasKept = false;
    try {
      pruneCache([]);
      partialWasKept = fakeFiles.has(
        'file:///cache/tracks/b9a55c16c191f52c1da55bc18927d7bb8c745b8bedfa41827145efcf11dd4ac0.mp3.part',
      );
    } finally {
      trackCacheTestState.holdDownload = false;
      trackCacheTestState.releaseDownload?.();
      await pending;
    }

    // Then pruning leaves the partial file available to finish
    expect(partialWasKept).toBe(true);
  });

  it('returns null and removes the partial file when a download fails', async () => {
    // Given a network download that fails after creating its partial file
    resetFileSystem();
    trackCacheTestState.downloadError = new Error('network down');
    const warning = spyOn(console, 'warn').mockImplementation(() => {});

    // When the track is cached
    const uri = await cacheTrack(TRACK);

    // Then the partial file is removed and playback can fall back to streaming
    expect(uri).toBeNull();
    expect(
      fakeFiles.has(
        'file:///cache/tracks/b9a55c16c191f52c1da55bc18927d7bb8c745b8bedfa41827145efcf11dd4ac0.mp3.part',
      ),
    ).toBe(false);
    expect(cachedUri(TRACK)).toBeNull();
    expect(warning).toHaveBeenCalledWith(
      `Failed to download track ${TRACK.id}`,
      trackCacheTestState.downloadError,
    );
    warning.mockRestore();
  });
});

describe('track cache management', () => {
  it('reuses prefetched audio when saving a track offline', async () => {
    // Given a remote track already downloaded by prefetch
    resetFileSystem();
    await cacheTrack(TRACK);

    // When the user saves it offline and clears the temporary cache
    const uri = await downloadTrack(TRACK);
    clearTrackCache();

    // Then an independent offline copy survives without another audio download
    expect(trackCacheTestState.downloadCalls).toBe(1);
    expect(uri).toBe(
      'file:///documents/downloads/b9a55c16c191f52c1da55bc18927d7bb8c745b8bedfa41827145efcf11dd4ac0.mp3',
    );
    expect(cachedUri(TRACK)).toBe(uri);
    expect(getDownloadedTracks()).toMatchObject([TRACK]);
  });

  it('copies local tracks into private offline storage', async () => {
    // Given a local track selected for offline storage
    resetFileSystem();

    // When the track is downloaded
    await downloadTrack(LOCAL_TRACK);

    // Then it is available offline without starting a network download
    expect(trackCacheTestState.downloadCalls).toBe(0);
    expect(getDownloadedTracks()).toMatchObject([
      { ...LOCAL_TRACK, downloadedAt: expect.any(Number) },
    ]);
  });

  it('preserves the original timestamp when a download record is unchanged', async () => {
    // Given a track already saved without lyrics
    resetFileSystem();
    await downloadTrack(TRACK);
    const originalTimestamp = getDownloadedTracks()[0]?.downloadedAt;

    // When the same track is downloaded again without metadata changes
    await downloadTrack(TRACK);

    // Then its timestamp and audio file are preserved
    expect(getDownloadedTracks()[0]?.downloadedAt).toBe(originalTimestamp);
    expect(trackCacheTestState.downloadCalls).toBe(1);
  });

  it('saves fetched lyrics with an explicit download', async () => {
    // Given a remote track with a lyrics endpoint
    resetFileSystem();
    globalThis.fetch = Object.assign(
      async () =>
        new Response(JSON.stringify({ Lyrics: [{ Text: 'Saved lyric' }] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      { preconnect: originalFetch.preconnect },
    );
    const track = { ...TRACK, lyricsUri: 'https://example.com/lyrics' };

    // When the track is downloaded for offline playback
    await downloadTrack(track);

    // Then the offline manifest keeps the lyrics with the audio metadata
    expect(getDownloadedTracks()).toMatchObject([{ lyrics: 'Saved lyric' }]);
  });

  it('updates saved lyrics without downloading the audio again', async () => {
    // Given a track already downloaded without lyrics
    resetFileSystem();
    await downloadTrack(TRACK);

    // When lyrics become available and the same track is downloaded again
    await downloadTrack({ ...TRACK, lyrics: 'Offline lyric' });
    await downloadTrack({ ...TRACK, lyrics: 'Offline lyric' });

    // Then its metadata is updated without another audio request
    expect(trackCacheTestState.downloadCalls).toBe(1);
    expect(getDownloadedTracks()).toMatchObject([{ ...TRACK, lyrics: 'Offline lyric' }]);
  });

  it('saves LRCLIB lyrics with an explicit download when the source has none', async () => {
    // Given a remote track with artist metadata but no source lyrics endpoint
    resetFileSystem();
    globalThis.fetch = Object.assign(
      async () =>
        new Response(
          JSON.stringify([
            {
              trackName: TRACK.title,
              artistName: 'Artist One',
              duration: 181,
              plainLyrics: 'Saved backup lyric',
            },
          ]),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      { preconnect: originalFetch.preconnect },
    );
    const track = { ...TRACK, artist: 'Artist One', durationMs: 181_000 };

    // When the track is downloaded for offline playback
    await downloadTrack(track);

    // Then the offline manifest keeps the LRCLIB lyrics with the audio metadata
    expect(getDownloadedTracks()).toMatchObject([{ lyrics: 'Saved backup lyric' }]);
  });

  it('keeps explicit downloads after prefetch pruning', async () => {
    // Given a track explicitly downloaded for offline playback
    resetFileSystem();
    await downloadTrack(TRACK);

    // When the temporary playback cache is pruned
    pruneCache([]);

    // Then the explicit download and its manifest entry remain available
    expect(getDownloadedTracks()).toMatchObject([{ ...TRACK, downloadedAt: expect.any(Number) }]);
    expect(cachedUri(TRACK)).not.toBeNull();
  });

  it('removes an explicit download and its manifest entry', async () => {
    // Given a track downloaded for offline playback
    resetFileSystem();
    await downloadTrack(TRACK);

    // When the track is removed from offline downloads
    removeDownloadedTrack(TRACK);

    // Then the track is no longer available offline
    expect(getDownloadedTracks()).toEqual([]);
    expect(cachedUri(TRACK)).toBeNull();
  });

  it('reports complete cached tracks and their total size', async () => {
    // Given one track downloaded into the cache
    resetFileSystem();
    await cacheTrack(TRACK);
    new FakeFile('file:///cache/tracks/incomplete.mp3.part').create();

    // When the cache stats are read
    const stats = getTrackCacheStats();

    // Then the complete track and its bytes are reported
    expect(stats).toEqual({ trackCount: 1, sizeBytes: 2048 });
  });

  it('ignores malformed entries in the downloaded-track manifest', () => {
    // Given a manifest containing entries that are not valid track records
    resetFileSystem();
    new FakeFile('file:///documents/downloads.json').write(
      JSON.stringify([null, {}, { ...TRACK, durationMs: 'unknown' }]),
    );

    // When the saved downloads are read
    const tracks = getDownloadedTracks();

    // Then invalid records are ignored
    expect(tracks).toEqual([]);
  });

  it('ignores a saved download whose normalization gain is not a number', async () => {
    // Given a downloaded track whose manifest entry carries a malformed gain
    resetFileSystem();
    await downloadTrack(TRACK);
    new FakeFile('file:///documents/downloads.json').write(
      JSON.stringify([{ ...getDownloadedTracks()[0], gainDb: 'loud' }]),
    );

    // When the saved downloads are read again
    trackCache.refreshDownloadedTracks();
    const tracks = getDownloadedTracks();

    // Then the malformed record is ignored
    expect(tracks).toEqual([]);
  });

  it('recovers with an empty list when the downloaded-track manifest is corrupt', () => {
    // Given the manifest contains invalid JSON
    resetFileSystem();
    new FakeFile('file:///documents/downloads.json').write('{invalid');
    const warning = spyOn(console, 'warn').mockImplementation(() => {});

    // When the saved downloads are read
    const tracks = getDownloadedTracks();

    // Then the cache reports no downloads and logs the corrupt manifest
    expect(tracks).toEqual([]);
    expect(warning).toHaveBeenCalledWith('Failed to read offline downloads', expect.any(Error));
    warning.mockRestore();
  });

  it('clears cached tracks without affecting the source track', async () => {
    // Given one track downloaded into the cache
    resetFileSystem();
    await cacheTrack(TRACK);

    // When the app cache is cleared
    clearTrackCache();

    // Then the cached file is gone and the source track remains usable
    expect(getTrackCacheStats()).toEqual({ trackCount: 0, sizeBytes: 0 });
    expect(cachedUri(TRACK)).toBeNull();
  });

  it('keeps the active cached track available during a clear', async () => {
    // Given a track that is currently playing from the cache
    resetFileSystem();
    await cacheTrack(TRACK);
    markCachedTrackActive(TRACK);

    // When the app cache is cleared
    clearTrackCache();

    // Then the active track remains available for uninterrupted playback
    expect(cachedUri(TRACK)).not.toBeNull();
    expect(getTrackCacheStats()).toEqual({ trackCount: 1, sizeBytes: 2048 });
  });
});

describe('track cache subscriptions', () => {
  it('does not notify when only the active playback track changes', () => {
    // Given a subscriber watching cached-file changes
    resetFileSystem();
    let changeCount = 0;
    const unsubscribe = subscribeToTrackCache(() => {
      changeCount += 1;
    });

    // When the active cached track changes
    markCachedTrackActive(TRACK);
    unsubscribe();

    // Then no cache file change is reported
    expect(changeCount).toBe(0);
  });

  it('notifies cache and download subscribers only for their own changes', async () => {
    // Given subscribers for cache files and offline downloads
    resetFileSystem();
    let cacheChangeCount = 0;
    let downloadChangeCount = 0;
    const unsubscribeCache = subscribeToTrackCache(() => {
      cacheChangeCount += 1;
    });
    const unsubscribeDownloads = subscribeToDownloadedTracks(() => {
      downloadChangeCount += 1;
    });

    // When a temporary cache file and an offline copy are written
    await cacheTrack(TRACK);
    await downloadTrack(TRACK);
    unsubscribeCache();
    unsubscribeDownloads();

    // Then each event reports only the storage collection that changed
    expect({ cacheChangeCount, downloadChangeCount }).toEqual({
      cacheChangeCount: 1,
      downloadChangeCount: 1,
    });
  });
});

describe('pruneCache', () => {
  it('notifies subscribers when pruning removes an oversized cached track', async () => {
    // Given an audio file in cache and a subscriber
    resetFileSystem();
    await cacheTrack(TRACK);
    Object.defineProperty([...fakeFiles.values()][0], 'size', { value: 70 * 1024 * 1024 });
    let changeCount = 0;
    const unsubscribe = subscribeToTrackCache(() => {
      changeCount += 1;
    });

    // When the cache evicts audio above its byte budget
    pruneCache([]);
    unsubscribe();

    // Then the file is removed and subscribers hear about the change
    expect(cachedUri(TRACK)).toBeNull();
    expect(changeCount).toBe(1);
  });
});

describe('useDownloads', () => {
  it('refreshes the downloaded list when a track is saved', async () => {
    // Given the hook is watching the offline cache
    resetFileSystem();
    const { result } = renderHook(() => useDownloads());

    // When a track is downloaded through the cache
    await act(async () => {
      await downloadTrack(TRACK);
    });

    // Then the hook exposes the saved track
    await waitFor(() => expect(result.current.downloadedTracks).toHaveLength(1));
    expect(result.current.isDownloaded(TRACK)).toBe(true);
  });

  it('skips a download request for an already saved track', async () => {
    // Given a track that is already stored for offline playback
    resetFileSystem();
    await downloadTrack(TRACK);
    const downloadCount = trackCacheTestState.downloadCalls;
    const { result } = renderHook(() => useDownloads());

    // When the hook receives another request for that track
    act(() => result.current.download(TRACK));

    // Then no duplicate file download starts
    expect(trackCacheTestState.downloadCalls).toBe(downloadCount);
    expect(result.current.isDownloading(TRACK)).toBe(false);
  });

  it('tracks a pending download and ignores duplicate requests', async () => {
    // Given the file download is held open
    resetFileSystem();
    trackCacheTestState.holdDownload = true;
    const { result } = renderHook(() => useDownloads());

    // When the same track is requested twice
    act(() => {
      result.current.download(TRACK);
      result.current.download(TRACK);
    });

    // Then the track remains pending with only one file request
    expect(result.current.isDownloading(TRACK)).toBe(true);
    expect(trackCacheTestState.downloadCalls).toBe(1);
    trackCacheTestState.holdDownload = false;
    trackCacheTestState.releaseDownload?.();
    await waitFor(() => expect(result.current.isDownloading(TRACK)).toBe(false));
  });

  it('clears the pending state and logs an unexpected download rejection', async () => {
    // Given the cache download function rejects unexpectedly
    resetFileSystem();
    const error = new Error('unexpected failure');
    const downloadSpy = spyOn(trackCache, 'downloadTrack').mockRejectedValue(error);
    const warning = spyOn(console, 'warn').mockImplementation(() => {});
    const { result } = renderHook(() => useDownloads());

    // When the hook requests the download
    act(() => result.current.download(TRACK));
    await waitFor(() => expect(result.current.isDownloading(TRACK)).toBe(false));

    // Then the failure is reported and the pending state is cleared
    expect(warning).toHaveBeenCalledWith(`Failed to download track ${TRACK.id}`, error);
    downloadSpy.mockRestore();
    warning.mockRestore();
  });

  it('forwards track removal to the cache', async () => {
    // Given a track stored for offline playback
    resetFileSystem();
    await downloadTrack(TRACK);
    const { result } = renderHook(() => useDownloads());

    // When the track is removed
    act(() => result.current.remove(TRACK));

    // Then the track is removed from the saved downloads
    expect(getDownloadedTracks()).toEqual([]);
  });
});
