import { useCallback, useEffect, useSyncExternalStore } from 'react';
import type { MusicSource } from '@/features/library/library.types';
import {
  getLibraryViews,
  LibraryView,
  parseLibraryView,
  resolveLibraryView,
} from '@/features/library/library-view';
import { createPersistedPreference } from '@/lib/persisted-preference';

const libraryViewPreference = createPersistedPreference<LibraryView>({
  key: 'home.library-view',
  fallback: LibraryView.Tracks,
  parse: parseLibraryView,
});

type UseLibraryView = {
  readonly view: LibraryView;
  readonly views: readonly LibraryView[];
  readonly setView: (view: LibraryView) => void;
};

/** The saved Home view, narrowed to what `source` can browse. */
export function useLibraryView(source: MusicSource | null): UseLibraryView {
  const storedView = useSyncExternalStore(
    libraryViewPreference.subscribe,
    libraryViewPreference.get,
    libraryViewPreference.get,
  );

  useEffect(() => {
    void libraryViewPreference
      .load()
      .catch((error: unknown) => console.warn('Failed to load library view preference', error));
  }, []);

  const setView = useCallback((view: LibraryView): void => {
    void libraryViewPreference
      .save(view)
      .catch((error: unknown) => console.warn('Failed to save library view preference', error));
  }, []);

  return {
    view: resolveLibraryView(storedView, source),
    views: getLibraryViews(source),
    setView,
  };
}
