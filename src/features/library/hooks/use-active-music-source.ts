import { useCallback, useEffect, useState } from 'react';

import { loadActiveSource, saveActiveSource } from '@/features/library/active-source.store';
import type { MusicSource } from '@/features/library/library.types';
import { resolveActiveSource } from '@/features/library/source.service';
import { useAvailableSources } from './use-available-sources';

type ActiveMusicSource = {
  readonly available: readonly MusicSource[];
  readonly activeSource: MusicSource | null;
  readonly selectSource: (source: MusicSource) => void;
};

export function useActiveMusicSource(isFocused = true): ActiveMusicSource {
  const { available, isResolving } = useAvailableSources();
  const [activeSource, setActiveSource] = useState<MusicSource | null>(null);

  useEffect(() => {
    if (!isFocused || isResolving) return;

    let active = true;
    void (async () => {
      try {
        const persisted = await loadActiveSource();
        if (active) setActiveSource(resolveActiveSource(available, persisted));
      } catch (error) {
        console.warn('Failed to load the active source', error);
        if (active) setActiveSource(resolveActiveSource(available, null));
      }
    })();
    return () => {
      active = false;
    };
  }, [available, isFocused, isResolving]);

  const selectSource = useCallback(
    (source: MusicSource): void => {
      if (!available.includes(source)) return;
      setActiveSource(source);
      void saveActiveSource(source).catch((error: unknown) => {
        console.warn('Failed to save the active source', error);
      });
    },
    [available],
  );

  return { available, activeSource, selectSource };
}
