import { useCallback, useRef, useState } from 'react';
import { Alert } from 'react-native';

import type { Track } from '@/shared/types/track';

type RandomQueueStart = {
  readonly currentTrackId: string | null;
  readonly play: (track: Track) => void;
};

type RandomQueue = {
  /** The queue to play from while random mode is on; null otherwise. */
  readonly tracks: readonly Track[] | null;
  readonly isLoading: boolean;
  readonly start: (request: RandomQueueStart) => void;
  readonly clear: () => void;
};

type ScopedTracks = { readonly scope: string | null; readonly tracks: readonly Track[] };

/** A random batch to queue in place of the visible list; it only applies to the scope it was loaded for. */
export function useRandomQueue(
  scope: string | null,
  loadTracks: (excludedTrackId: string | null) => Promise<readonly Track[]>,
): RandomQueue {
  const [randomTracks, setRandomTracks] = useState<ScopedTracks | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const isLoadingRef = useRef(false);

  const start = useCallback(
    ({ currentTrackId, play }: RandomQueueStart): void => {
      if (isLoadingRef.current) return;
      isLoadingRef.current = true;
      setIsLoading(true);
      void loadTracks(currentTrackId)
        .then((tracks) => {
          const [firstTrack] = tracks;
          if (firstTrack === undefined) {
            Alert.alert('Random', 'No other songs to play.');
            return;
          }
          setRandomTracks({ scope, tracks });
          play(firstTrack);
        })
        .catch((error: unknown) => {
          console.warn('Random tracks load failed', error);
          Alert.alert('Random', 'Could not load random songs.');
        })
        .finally(() => {
          isLoadingRef.current = false;
          setIsLoading(false);
        });
    },
    [loadTracks, scope],
  );

  const clear = useCallback((): void => setRandomTracks(null), []);

  return {
    tracks: randomTracks?.scope === scope ? randomTracks.tracks : null,
    isLoading,
    start,
    clear,
  };
}
