import { beforeEach, describe, expect, it, mock } from 'bun:test';
import { act, renderHook, waitFor } from '@testing-library/react';

import { SortDirection, TrackSort } from '@/shared/types/track-sort';
import type { SortSelection } from '@/shared/types/track-sort';

let savedSelection: SortSelection = {
  sort: TrackSort.Alphabetical,
  direction: SortDirection.Ascending,
};
let savedScope = '';

mock.module('../playback-preferences.store', () => ({
  DEFAULT_SORT_SELECTION: { sort: TrackSort.Alphabetical, direction: SortDirection.Ascending },
  loadSortSelection: async () => savedSelection,
  saveSortSelection: async (scope: string, selection: SortSelection): Promise<void> => {
    savedScope = scope;
    savedSelection = selection;
  },
}));

const { usePersistentSortSelection } = await import('./use-persistent-sort-selection');

beforeEach(() => {
  savedSelection = { sort: TrackSort.Alphabetical, direction: SortDirection.Ascending };
  savedScope = '';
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
});
