import { useCallback, useEffect, useRef, useState } from 'react';

import { showNotice } from '@/shared/overlays/notice.store';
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
  // Raised whenever the listener chose something else, so a late answer is dropped.
  const requestRef = useRef(0);

  const cancel = useCallback((): void => {
    requestRef.current += 1;
    isLoadingRef.current = false;
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: an answer for another scope is out of date
  useEffect(() => {
    return () => {
      cancel();
      setIsLoading(false);
    };
  }, [cancel, scope]);

  const start = useCallback(
    ({ currentTrackId, play }: RandomQueueStart): void => {
      if (isLoadingRef.current) return;
      isLoadingRef.current = true;
      const request = ++requestRef.current;
      setIsLoading(true);
      void loadTracks(currentTrackId)
        .then((tracks) => {
          if (requestRef.current !== request) return;
          const [firstTrack] = tracks;
          if (firstTrack === undefined) {
            showNotice({ glyph: 'shuffle', title: 'No other songs to play' });
            return;
          }
          setRandomTracks({ scope, tracks });
          play(firstTrack);
        })
        .catch((error: unknown) => {
          if (requestRef.current !== request) return;
          console.warn('Random tracks load failed', error);
          showNotice({ glyph: 'error', title: 'Couldn’t shuffle your songs' });
        })
        .finally(() => {
          if (requestRef.current !== request) return;
          isLoadingRef.current = false;
          setIsLoading(false);
        });
    },
    [loadTracks, scope],
  );

  const clear = useCallback((): void => {
    cancel();
    setIsLoading(false);
    setRandomTracks(null);
  }, [cancel]);

  return {
    tracks: randomTracks?.scope === scope ? randomTracks.tracks : null,
    isLoading,
    start,
    clear,
  };
}
