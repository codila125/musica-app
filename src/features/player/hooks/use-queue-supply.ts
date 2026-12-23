import { type RefObject, useCallback, useEffect, useRef } from 'react';
import { splitQueueAt } from '@/features/player/queue.service';
import type { QueueState } from '@/features/player/queue-state.service';
import type { Track } from '@/shared/types/track';

import type { PlayerSourceKey } from './use-queue-registry';

/** With fewer songs than this to come, more are asked for. */
const FEWEST_UPCOMING = 10;

/** Where a queue gets more songs from than its page has loaded; null when there are none. */
export type QueueSupply = {
  /** Loads the next page, for songs that play in order. */
  readonly loadMore: (() => void) | null;
  /** Random songs from everything the source has, for songs that play shuffled. */
  readonly drawRandom: (() => Promise<readonly Track[]>) | null;
};

export const NO_SUPPLY: QueueSupply = { loadMore: null, drawRandom: null };

type QueueSupplyOptions = {
  readonly queues: ReadonlyMap<PlayerSourceKey, QueueState>;
  readonly currentTrackId: string | null;
  readonly currentSourceKeyRef: RefObject<PlayerSourceKey>;
  readonly onDrawn: (sourceKey: PlayerSourceKey, tracks: readonly Track[]) => void;
};

/** Tops up the playing queue before it runs out, so songs repeat only once all have played. */
export function useQueueSupply({
  queues,
  currentTrackId,
  currentSourceKeyRef,
  onDrawn,
}: QueueSupplyOptions): (sourceKey: PlayerSourceKey, supply: QueueSupply) => void {
  const suppliesRef = useRef<ReadonlyMap<PlayerSourceKey, QueueSupply>>(new Map());
  // Asking once per song keeps a source that has nothing new from being asked again and again.
  const askedForRef = useRef<string | null>(null);

  useEffect(() => {
    const sourceKey = currentSourceKeyRef.current;
    const queue = queues.get(sourceKey);
    if (currentTrackId === null || queue === undefined || queue.playbackMode === 'repeat') return;
    if (splitQueueAt(queue.playbackTracks, currentTrackId).after.length >= FEWEST_UPCOMING) return;

    const { loadMore, drawRandom } = suppliesRef.current.get(sourceKey) ?? NO_SUPPLY;
    const isShuffled = queue.isRandom || queue.playbackMode === 'shuffle';
    const request = [sourceKey, currentTrackId, isShuffled].join(':');
    if (askedForRef.current === request) return;
    if (!isShuffled) {
      if (loadMore === null) return;
      askedForRef.current = request;
      loadMore();
      return;
    }
    if (drawRandom === null) return;
    askedForRef.current = request;
    void drawRandom()
      .then((tracks) => onDrawn(sourceKey, tracks))
      // The songs that are there play on, and the next one asks again.
      .catch((error: unknown) => console.warn('Could not draw more songs', error));
  }, [currentSourceKeyRef, currentTrackId, onDrawn, queues]);

  return useCallback((sourceKey: PlayerSourceKey, supply: QueueSupply): void => {
    suppliesRef.current = new Map(suppliesRef.current).set(sourceKey, supply);
  }, []);
}
