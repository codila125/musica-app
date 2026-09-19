import { describe, expect, it, mock } from 'bun:test';

import type { Track } from '@/shared/types/track';

let downloadCalls = 0;
let holdDownload = false;
let releaseDownload: (() => void) | undefined;
const files = new Map<string, FakeFile>();

class FakeDirectory {
  readonly uri = 'file:///cache/tracks';
  readonly exists = true;

  create(): void {}

  list(): FakeFile[] {
    return [...files.values()];
  }
}

class FakeFile {
  readonly uri: string;
  readonly name: string;
  readonly size = 2048;
  exists: boolean;

  constructor(...uris: (string | FakeDirectory | FakeFile)[]) {
    const lastUri = uris.at(-1);
    const uri = typeof lastUri === 'string' ? lastUri : (lastUri?.uri ?? '');
    this.uri = uri.startsWith('file:///') ? uri : `file:///cache/tracks/${uri}`;
    this.name = this.uri.split('/').at(-1) ?? '';
    this.exists = files.has(this.uri);
  }

  delete(): void {
    files.delete(this.uri);
    this.exists = false;
  }

  async move(destination: FakeFile): Promise<void> {
    if (!files.has(this.uri)) throw new Error('source file is missing');
    files.delete(this.uri);
    files.set(destination.uri, destination);
    destination.exists = true;
  }

  static async downloadFileAsync(_url: string, destination: FakeFile): Promise<FakeFile> {
    downloadCalls += 1;
    files.set(destination.uri, destination);
    destination.exists = true;

    if (holdDownload) {
      await new Promise<void>((resolve) => {
        releaseDownload = resolve;
      });
    }

    return new FakeFile(destination.uri);
  }
}

mock.module('expo-file-system', () => ({
  Directory: FakeDirectory,
  File: FakeFile,
  Paths: { cache: new FakeDirectory() },
}));

const {
  cacheTrack,
  cachedUri,
  clearTrackCache,
  getTrackCacheStats,
  markCachedTrackActive,
  pruneCache,
  subscribeToTrackCache,
} = await import('./track-cache');

const TRACK: Track = {
  id: 'one',
  uri: 'https://example.com/one.mp3',
  title: 'One',
  durationMs: 1,
};

function resetFileSystem(): void {
  markCachedTrackActive(null);
  holdDownload = false;
  releaseDownload?.();
  releaseDownload = undefined;
  downloadCalls = 0;
  files.clear();
}

describe('cacheTrack', () => {
  it('shares one download when the same track is requested concurrently', async () => {
    // Given an uncached track requested by two callers at the same time
    resetFileSystem();

    // When both callers cache the track
    await Promise.all([cacheTrack(TRACK), cacheTrack(TRACK)]);

    // Then only one file download starts
    expect(downloadCalls).toBe(1);
  });

  it('keeps an active partial download when pruning the cache', async () => {
    // Given a track whose download is still in progress
    resetFileSystem();
    holdDownload = true;
    const pending = cacheTrack(TRACK);
    await Promise.resolve();

    // When the cache is pruned without keeping that track
    let partialWasKept = false;
    try {
      pruneCache([]);
      partialWasKept = files.has('file:///cache/tracks/one.mp3.part');
    } finally {
      holdDownload = false;
      releaseDownload?.();
      await pending;
    }

    // Then pruning leaves the partial file available to finish
    expect(partialWasKept).toBe(true);
  });
});

describe('track cache management', () => {
  it('reports complete cached tracks and their total size', async () => {
    // Given one track downloaded into the cache
    resetFileSystem();
    await cacheTrack(TRACK);

    // When the cache stats are read
    const stats = getTrackCacheStats();

    // Then the complete track and its bytes are reported
    expect(stats).toEqual({ trackCount: 1, sizeBytes: 2048 });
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

  it('notifies subscribers after caching and clearing tracks', async () => {
    // Given a subscriber watching the track cache
    resetFileSystem();
    let changeCount = 0;
    const unsubscribe = subscribeToTrackCache(() => {
      changeCount += 1;
    });

    // When a track is cached and the cache is cleared
    await cacheTrack(TRACK);
    clearTrackCache();
    unsubscribe();

    // Then each cache change is reported once
    expect(changeCount).toBe(2);
  });

  it('notifies subscribers when the active track changes', async () => {
    // Given a cached track and a subscriber watching cache changes
    resetFileSystem();
    await cacheTrack(TRACK);
    let changeCount = 0;
    const unsubscribe = subscribeToTrackCache(() => {
      changeCount += 1;
    });

    // When playback switches to and then away from the cached track
    markCachedTrackActive(TRACK);
    markCachedTrackActive(null);
    unsubscribe();

    // Then both active-track changes are reported
    expect(changeCount).toBe(2);
  });
});
