import { useCallback, useEffect, useState } from 'react';

import type { Track } from '@/shared/types/track';

import type { MusicSource } from '../library.types';
import { loadActiveSource, saveActiveSource } from '../active-source.store';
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
  readonly loadMore: () => void;
  readonly selectSource: (source: MusicSource) => void;
};

export function useMusicSource(): UseMusicSource {
  const { available, isResolving } = useAvailableSources();
  const [activeSource, setActiveSource] = useState<MusicSource | null>(null);
  const pages = useTrackPages(activeSource);

  useEffect(() => {
    if (isResolving) {
      return;
    }
    let active = true;
    void (async () => {
      const persisted = await loadActiveSource();
      if (active) {
        setActiveSource(resolveActiveSource(available, persisted));
      }
    })();
    return () => {
      active = false;
    };
  }, [available, isResolving]);

  const selectSource = useCallback((source: MusicSource) => {
    setActiveSource(source);
    void saveActiveSource(source);
  }, []);

  return { available, activeSource, selectSource, ...pages };
}
