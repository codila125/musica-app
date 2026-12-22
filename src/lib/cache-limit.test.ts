import { beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { mockSecureStore } from './secure-store.test-support';
import { FakeFile, fakeFiles, mockFileSystem, resetFileSystem } from './track-cache.test-support';

await mockSecureStore();
await mockFileSystem();
const SecureStore = await import('expo-secure-store');
const cacheLimitPreference = await import('./cache-limit-preference');
const { getCacheLimitBytes, loadCacheLimit, saveCacheLimit } = cacheLimitPreference;
const { pruneCache } = await import('./track-cache');

const MEGABYTE = 1024 * 1024;

function addCachedSong(name: string, megabytes: number): void {
  const uri = `file:///cache/tracks/${name}`;
  fakeFiles.set(uri, Object.assign(new FakeFile(uri), { size: megabytes * MEGABYTE }));
}

function cachedSongNames(): readonly string[] {
  return [...fakeFiles.values()].map((file) => file.name);
}

beforeEach(() => {
  resetFileSystem();
});

describe('playback cache limit', () => {
  it('keeps a large cache until the saved limit is known', () => {
    // Given 200 MB of songs left by an earlier session and a limit still loading
    const unloadedLimit = spyOn(cacheLimitPreference, 'getCacheLimitBytes').mockReturnValue(null);
    addCachedSong('older.mp3', 100);
    addCachedSong('newer.mp3', 100);

    // When the cache is pruned
    pruneCache([]);
    unloadedLimit.mockRestore();

    // Then no song is thrown away on a guess
    expect(cachedSongNames()).toEqual(['older.mp3', 'newer.mp3']);
  });

  it('limits the cache to 64 MB when nothing was chosen', async () => {
    // Given 80 MB of songs and no saved choice
    addCachedSong('older.mp3', 40);
    addCachedSong('newer.mp3', 40);
    await loadCacheLimit();

    // When the cache is pruned
    pruneCache([]);

    // Then the oldest song makes room
    expect(getCacheLimitBytes()).toBe(64 * MEGABYTE);
    expect(cachedSongNames()).toEqual(['newer.mp3']);
  });

  it('keeps more songs after a larger limit is chosen', async () => {
    // Given 200 MB of songs and a 256 MB limit
    addCachedSong('older.mp3', 100);
    addCachedSong('newer.mp3', 100);
    await saveCacheLimit(256 * MEGABYTE);

    // When the cache is pruned
    pruneCache([]);

    // Then every song stays
    expect(cachedSongNames()).toEqual(['older.mp3', 'newer.mp3']);
  });

  it('ignores a saved limit the app does not offer', async () => {
    // Given an unreadable saved limit
    await SecureStore.setItemAsync('player.cache-limit-bytes', 'lots');

    // When the limit loads
    await loadCacheLimit();

    // Then the default applies
    expect(getCacheLimitBytes()).toBe(64 * MEGABYTE);
  });
});
