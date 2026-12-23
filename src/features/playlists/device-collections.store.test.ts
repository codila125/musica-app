import { afterEach, describe, expect, it } from 'bun:test';
import { mockModuleForFile } from '@/lib/mock-module.test-support';

let savedText: string | null = null;

class MockFile {
  get exists(): boolean {
    return savedText !== null;
  }

  create(): void {
    savedText = '';
  }

  textSync(): string {
    return savedText ?? '';
  }

  writeSync(value: string): void {
    savedText = value;
  }

  moveSync(): void {}
}

await mockModuleForFile('expo-file-system', () => ({ File: MockFile, Paths: { document: {} } }));

const { getLocalFavoriteIds, setLocalFavoriteMembership } = await import(
  './device-collections.store'
);

afterEach(() => {
  savedText = null;
});

describe('setLocalFavoriteMembership', () => {
  it('adds a track once to local favorites', () => {
    // Given no local favorites

    // When the same track is favorited twice
    setLocalFavoriteMembership('track-1', true);
    setLocalFavoriteMembership('track-1', true);

    // Then it appears once in local favorites
    expect(getLocalFavoriteIds()).toEqual(['track-1']);
  });

  it('removes a track from local favorites', () => {
    // Given one track in local favorites
    setLocalFavoriteMembership('track-1', true);

    // When the track is removed from favorites
    setLocalFavoriteMembership('track-1', false);

    // Then no local favorite remains
    expect(getLocalFavoriteIds()).toEqual([]);
  });
});
