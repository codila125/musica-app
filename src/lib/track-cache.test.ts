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

const { cacheTrack, pruneCache } = await import('./track-cache');

const TRACK: Track = {
  id: 'one',
  uri: 'https://example.com/one.mp3',
  title: 'One',
  durationMs: 1,
};

function resetFileSystem(): void {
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
