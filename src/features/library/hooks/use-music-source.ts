import { useCallback, useEffect, useState } from 'react';

import { fetchAudioAssets } from '@/lib/media-library';

import { toTracks } from '../library.service';
import type { MusicSource, SourceTracksState } from '../library.types';
import { loadActiveSource, saveActiveSource } from '../active-source.store';
import { resolveActiveSource } from '../source.service';
import { useAvailableSources } from './use-available-sources';

type UseMusicSource = {
  readonly available: readonly MusicSource[];
  readonly activeSource: MusicSource | null;
  readonly tracks: SourceTracksState;
  readonly selectSource: (source: MusicSource) => void;
};

async function loadTracksFor(source: MusicSource): Promise<SourceTracksState> {
  if (source !== 'local') {
    // Remote track browsing arrives in Phase B.
    return { status: 'unsupported' };
  }
  try {
    const records = await fetchAudioAssets();
    return { status: 'ready', tracks: toTracks(records) };
  } catch (error) {
    console.warn('Local track scan failed', error);
    // ponytail: swallow-to-empty on local scan failure; add an error status if it matters.
    return { status: 'ready', tracks: [] };
  }
}

export function useMusicSource(): UseMusicSource {
  const { available, isResolving } = useAvailableSources();
  const [activeSource, setActiveSource] = useState<MusicSource | null>(null);
  const [tracks, setTracks] = useState<SourceTracksState>({ status: 'idle' });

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

  useEffect(() => {
    let active = true;
    void (async () => {
      if (activeSource === null) {
        if (active) {
          setTracks({ status: 'idle' });
        }
        return;
      }
      setTracks({ status: 'loading' });
      const next = await loadTracksFor(activeSource);
      if (active) {
        setTracks(next);
      }
    })();
    return () => {
      active = false;
    };
  }, [activeSource]);

  const selectSource = useCallback((source: MusicSource) => {
    setActiveSource(source);
    void saveActiveSource(source);
  }, []);

  return { available, activeSource, tracks, selectSource };
}
