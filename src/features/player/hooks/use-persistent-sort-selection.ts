import { useCallback, useEffect, useState } from 'react';

import type { SortSelection } from '@/shared/types/track-sort';

import {
  DEFAULT_SORT_SELECTION,
  loadSortSelection,
  type PlaybackPreferenceScope,
  saveSortSelection,
} from '../playback-preferences.store';

type UsePersistentSortSelection = {
  readonly sortSelection: SortSelection;
  readonly setSortSelection: (selection: SortSelection) => void;
};

export function usePersistentSortSelection(
  scope: PlaybackPreferenceScope,
): UsePersistentSortSelection {
  const [sortSelection, setSortSelectionState] = useState<SortSelection>(DEFAULT_SORT_SELECTION);

  useEffect(() => {
    let active = true;
    void loadSortSelection(scope)
      .then((selection) => {
        if (active) setSortSelectionState(selection);
      })
      .catch((error: unknown) => {
        console.warn(`Failed to load ${scope} sort preference`, error);
      });
    return () => {
      active = false;
    };
  }, [scope]);

  const setSortSelection = useCallback(
    (selection: SortSelection): void => {
      setSortSelectionState(selection);
      void saveSortSelection(scope, selection).catch((error: unknown) => {
        console.warn(`Failed to save ${scope} sort preference`, error);
      });
    },
    [scope],
  );

  return { sortSelection, setSortSelection };
}
