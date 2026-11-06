import { beforeEach, describe, expect, it } from 'bun:test';
import { mockModuleForFile } from '@/lib/mock-module.test-support';
import { SortDirection, TrackSort } from '@/shared/types/track-sort';

let invalidValue: string | null = null;
const storedValues = new Map<string, string>();

await mockModuleForFile('expo-secure-store', () => ({
  getItemAsync: async (key: string): Promise<string | null> =>
    invalidValue ?? storedValues.get(key) ?? null,
  setItemAsync: async (key: string, value: string): Promise<void> => {
    storedValues.set(key, value);
  },
}));

const { loadPlaybackMode, loadSortSelection, savePlaybackMode, saveSortSelection } = await import(
  './playback-preferences.store'
);

beforeEach(() => {
  invalidValue = null;
  storedValues.clear();
});

describe('playback preference store', () => {
  it('persists repeat-current-track mode', async () => {
    // Given the current-track repeat mode

    // When the online playback mode is saved and loaded
    await savePlaybackMode('online', 'repeat');
    const mode = await loadPlaybackMode('online');

    // Then repeat-current-track is restored
    expect(mode).toBe('repeat');
  });

  it('restores shuffle preferences saved by previous app versions', async () => {
    // Given shuffle was enabled with the legacy storage key
    storedValues.set('player.shuffle.online', 'true');

    // When the playback mode is loaded
    const mode = await loadPlaybackMode('online');

    // Then the old preference becomes shuffle mode
    expect(mode).toBe('shuffle');
  });

  it('keeps online and offline playback preferences separate', async () => {
    // Given different preferences for online and offline playback
    const onlineSort = { sort: TrackSort.Date, direction: SortDirection.Descending };
    const offlineSort = { sort: TrackSort.Length, direction: SortDirection.Ascending };

    // When each playback context saves its preferences
    await saveSortSelection('online', onlineSort);
    await savePlaybackMode('online', 'shuffle');
    await saveSortSelection('offline', offlineSort);
    await savePlaybackMode('offline', 'normal');

    // Then each context loads its own values
    expect(await loadSortSelection('online')).toEqual(onlineSort);
    expect(await loadPlaybackMode('online')).toBe('shuffle');
    expect(await loadSortSelection('offline')).toEqual(offlineSort);
    expect(await loadPlaybackMode('offline')).toBe('normal');
  });

  it('falls back when a stored sort selection is invalid', async () => {
    // Given an invalid persisted sort selection
    invalidValue = JSON.stringify({ sort: 'unsupported', direction: SortDirection.Ascending });

    // When the sort selection is loaded
    const selection = await loadSortSelection('online');

    // Then the default selection is returned
    expect(selection).toEqual({
      sort: TrackSort.Alphabetical,
      direction: SortDirection.Ascending,
    });
  });

  it('falls back when a stored playback mode is invalid', async () => {
    // Given an invalid persisted playback mode
    invalidValue = 'sometimes';

    // When the playback mode is loaded
    const mode = await loadPlaybackMode('offline');

    // Then normal playback is selected by default
    expect(mode).toBe('normal');
  });
});
