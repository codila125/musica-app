import { afterEach, describe, expect, it, mock } from 'bun:test';

import type { Track } from '@/shared/types/track';

let downloadCalls = 0;
let holdDownload = false;
let releaseDownload: (() => void) | undefined;
const files = new Map<string, FakeFile>();
const contents = new Map<string, string>();

function resolveUri(uris: (string | FakeDirectory | FakeFile)[]): string {
  const [first, ...rest] = uris;
  let uri = typeof first === 'string' ? first : (first?.uri ?? '');
  for (const part of rest) {
    uri = `${uri.replace(/\/$/, '')}/${typeof part === 'string' ? part : part.uri}`;
  }
  return uri;
}

class FakeDirectory {
  readonly uri: string;
  readonly exists = true;

  constructor(...uris: (string | FakeDirectory)[]) {
    this.uri = resolveUri(uris);
  }

  create(): void {}

  list(): FakeFile[] {
    const prefix = `${this.uri}/`;
    return [...files.values()].filter(
      (file) => file.uri.startsWith(prefix) && !file.uri.slice(prefix.length).includes('/'),
    );
  }
}

class FakeFile {
  readonly uri: string;
  readonly name: string;
  readonly size = 2048;
  exists: boolean;

  constructor(...uris: (string | FakeDirectory | FakeFile)[]) {
    this.uri = resolveUri(uris);
    this.name = this.uri.split('/').at(-1) ?? '';
    this.exists = files.has(this.uri);
  }

  delete(): void {
    files.delete(this.uri);
    contents.delete(this.uri);
    this.exists = false;
  }

  create(): void {
    files.set(this.uri, this);
    this.exists = true;
  }

  write(value: string): void {
    files.set(this.uri, this);
    contents.set(this.uri, value);
    this.exists = true;
  }

  textSync(): string {
    return contents.get(this.uri) ?? '';
  }

  async move(destination: FakeFile): Promise<void> {
    if (!files.has(this.uri)) throw new Error('source file is missing');
    files.delete(this.uri);
    const value = contents.get(this.uri);
    contents.delete(this.uri);
    files.set(destination.uri, destination);
    if (value !== undefined) contents.set(destination.uri, value);
    destination.exists = true;
  }

  async copy(destination: FakeFile): Promise<void> {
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
  Paths: { cache: new FakeDirectory('file:///cache') },
}));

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
  subscribeToTrackCache,
} = await import('./track-cache');

const originalFetch = globalThis.fetch;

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

function resetFileSystem(): void {
  markCachedTrackActive(null);
  holdDownload = false;
  releaseDownload?.();
  releaseDownload = undefined;
  downloadCalls = 0;
  files.clear();
  contents.clear();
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
  it('copies local tracks into private offline storage', async () => {
    // Given a local track selected for offline storage
    resetFileSystem();

    // When the track is downloaded
    await downloadTrack(LOCAL_TRACK);

    // Then it is available offline without starting a network download
    expect(downloadCalls).toBe(0);
    expect(getDownloadedTracks()).toMatchObject([
      { ...LOCAL_TRACK, downloadedAt: expect.any(Number) },
    ]);
  });

  it('records when an explicit download was created', async () => {
    // Given a track selected for offline storage
    resetFileSystem();

    // When the track is downloaded
    await downloadTrack(TRACK);

    // Then its offline record includes a download timestamp
    expect(getDownloadedTracks()[0]).toMatchObject({ downloadedAt: expect.any(Number) });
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

  it('saves LRCLIB lyrics with an explicit download when the source has none', async () => {
    // Given a remote track with artist metadata but no source lyrics endpoint
    resetFileSystem();
    globalThis.fetch = Object.assign(
      async () =>
        new Response(
          JSON.stringify({ artistName: 'Artist One', plainLyrics: 'Saved backup lyric' }),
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
