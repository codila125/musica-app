import { beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { act, renderHook, waitFor } from '@testing-library/react';
import { mockModuleForFile } from '@/lib/mock-module.test-support';
import type { SortSelection } from '@/shared/types/track-sort';
import { SortDirection, TrackSort } from '@/shared/types/track-sort';

let savedSelection: SortSelection = {
  sort: TrackSort.Alphabetical,
  direction: SortDirection.Ascending,
};
let savedScope = '';
let loadError: Error | null = null;
let saveError: Error | null = null;

await mockModuleForFile('@/features/player/playback-preferences.store', () => ({
  DEFAULT_SORT_SELECTION: { sort: TrackSort.Alphabetical, direction: SortDirection.Ascending },
  loadSortSelection: async () => {
    if (loadError !== null) throw loadError;
    return savedSelection;
  },
  saveSortSelection: async (scope: string, selection: SortSelection): Promise<void> => {
    if (saveError !== null) throw saveError;
    savedScope = scope;
    savedSelection = selection;
  },
}));

const { usePersistentSortSelection } = await import('./use-persistent-sort-selection');

beforeEach(() => {
  savedSelection = { sort: TrackSort.Alphabetical, direction: SortDirection.Ascending };
  savedScope = '';
  loadError = null;
  saveError = null;
});

describe('usePersistentSortSelection', () => {
  it('loads the saved sort for its playback context', async () => {
    // Given the offline context has a saved descending length sort
    savedSelection = { sort: TrackSort.Length, direction: SortDirection.Descending };

    // When the hook loads the offline preference
    const { result } = renderHook(() => usePersistentSortSelection('offline'));
    await waitFor(() => expect(result.current.sortSelection).toEqual(savedSelection));

    // Then the saved selection is exposed
    expect(result.current.sortSelection).toEqual({
      sort: TrackSort.Length,
      direction: SortDirection.Descending,
    });
  });

  it('saves a changed sort for its playback context', async () => {
    // Given the online sort preference hook
    const { result } = renderHook(() => usePersistentSortSelection('online'));
    const selection = { sort: TrackSort.Date, direction: SortDirection.Descending };

    // When the user selects latest-added tracks
    act(() => result.current.setSortSelection(selection));
    await waitFor(() => expect(savedScope).toBe('online'));

    // Then the selected sort is persisted
    expect(savedSelection).toEqual(selection);
  });

  it('keeps the default sort when loading the saved preference fails', async () => {
    // Given preference storage rejects its read
    loadError = new Error('storage failed');
    const warning = spyOn(console, 'warn').mockImplementation(() => {});

    // When the sort selection hook loads
    const { result } = renderHook(() => usePersistentSortSelection('offline'));
    await waitFor(() => expect(warning).toHaveBeenCalled());

    // Then the default sort remains available and the failure is reported
    expect(result.current.sortSelection).toEqual({
      sort: TrackSort.Alphabetical,
      direction: SortDirection.Ascending,
    });
    expect(warning).toHaveBeenCalledWith('Failed to load offline sort preference', loadError);
    warning.mockRestore();
  });

  it('keeps a changed sort selected when saving the preference fails', async () => {
    // Given preference storage rejects writes
    saveError = new Error('storage failed');
    savedSelection = { sort: TrackSort.Date, direction: SortDirection.Descending };
    const warning = spyOn(console, 'warn').mockImplementation(() => {});
    const { result } = renderHook(() => usePersistentSortSelection('online'));
    await waitFor(() => expect(result.current.sortSelection).toEqual(savedSelection));
    const selection = { sort: TrackSort.Length, direction: SortDirection.Descending };

    // When the user changes the sort
    act(() => result.current.setSortSelection(selection));
    await waitFor(() => expect(warning).toHaveBeenCalled());

    // Then the screen uses the new selection and reports the failed save
    expect(result.current.sortSelection).toEqual(selection);
    expect(warning).toHaveBeenCalledWith('Failed to save online sort preference', saveError);
    warning.mockRestore();
  });
});
