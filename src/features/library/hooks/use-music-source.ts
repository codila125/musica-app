import { useCallback, useEffect, useState } from 'react';

import type { Track } from '@/shared/types/track';
import type { SortSelection } from '@/shared/types/track-sort';
import { loadActiveSource, saveActiveSource } from '../active-source.store';
import type { MusicSource } from '../library.types';
import { resolveActiveSource } from '../source.service';
import { useAvailableSources } from './use-available-sources';
import { useTrackPages } from './use-track-pages';

type UseMusicSource = {
  readonly available: readonly MusicSource[];
  readonly activeSource: MusicSource | null;
  readonly tracks: readonly Track[];
  readonly isLoading: boolean;
  readonly isLoadingMore: boolean;
  readonly hasMore: boolean;
  readonly error: string | null;
  readonly retry: () => void;
  readonly loadMore: () => void;
  readonly selectSource: (source: MusicSource) => void;
};

export function useMusicSource(sortSelection?: SortSelection): UseMusicSource {
  const { available, isResolving } = useAvailableSources();
  const [activeSource, setActiveSource] = useState<MusicSource | null>(null);
  const pages = useTrackPages(activeSource, sortSelection);

  useEffect(() => {
    if (isResolving) {
      return;
    }
    let active = true;
    void (async () => {
      try {
        const persisted = await loadActiveSource();
        if (active) {
          setActiveSource(resolveActiveSource(available, persisted));
        }
      } catch (error) {
        console.warn('Failed to load the active source', error);
        if (active) {
          setActiveSource(resolveActiveSource(available, null));
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [available, isResolving]);

  const selectSource = useCallback((source: MusicSource) => {
    setActiveSource(source);
    void saveActiveSource(source).catch((error: unknown) => {
      console.warn('Failed to save the active source', error);
    });
  }, []);

  return { available, activeSource, selectSource, ...pages };
}
