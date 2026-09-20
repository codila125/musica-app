import { beforeEach, describe, expect, it, mock } from 'bun:test';

import { SortDirection, TrackSort } from '@/shared/types/track-sort';

let invalidValue: string | null = null;
const storedValues = new Map<string, string>();

mock.module('expo-secure-store', () => ({
  getItemAsync: async (key: string): Promise<string | null> => invalidValue ?? storedValues.get(key) ?? null,
  setItemAsync: async (key: string, value: string): Promise<void> => {
    storedValues.set(key, value);
  },
}));

const {
  loadShuffleState,
  loadSortSelection,
  saveShuffleState,
  saveSortSelection,
} = await import('./playback-preferences.store');

beforeEach(() => {
  invalidValue = null;
  storedValues.clear();
});

describe('playback preference store', () => {
  it('keeps online and offline sort and shuffle preferences separate', async () => {
    // Given different preferences for online and offline playback
    const onlineSort = { sort: TrackSort.Date, direction: SortDirection.Descending };
    const offlineSort = { sort: TrackSort.Length, direction: SortDirection.Ascending };

    // When each playback context saves its preferences
    await saveSortSelection('online', onlineSort);
    await saveShuffleState('online', true);
    await saveSortSelection('offline', offlineSort);
    await saveShuffleState('offline', false);

    // Then each context loads its own values
    expect(await loadSortSelection('online')).toEqual(onlineSort);
    expect(await loadShuffleState('online')).toBe(true);
    expect(await loadSortSelection('offline')).toEqual(offlineSort);
    expect(await loadShuffleState('offline')).toBe(false);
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

  it('falls back when a stored shuffle value is invalid', async () => {
    // Given an invalid persisted shuffle value
    invalidValue = 'sometimes';

    // When the shuffle state is loaded
    const isShuffled = await loadShuffleState('offline');

    // Then shuffle is off by default
    expect(isShuffled).toBe(false);
  });
});
