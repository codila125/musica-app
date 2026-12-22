import { useEffect, useMemo, useSyncExternalStore } from 'react';
import type { PlaybackMode } from '@/features/player/player.service';
import { tracksToPrefetch } from '@/features/player/prefetch.service';
import {
  getPrefetchEnabled,
  loadPrefetchEnabled,
  subscribeToPrefetchPreference,
} from '@/features/player/prefetch-preferences';
import { EMPTY_TRACKS } from '@/features/player/queue.service';
import {
  DEFAULT_CACHE_LIMIT_BYTES,
  getCacheLimitBytes,
  loadCacheLimit,
  subscribeToCacheLimit,
} from '@/lib/cache-limit-preference';
import { createTrackPrefetcher } from '@/lib/track-prefetch';
import { usePrefetchNetwork } from '@/lib/use-prefetch-network';
import type { Track } from '@/shared/types/track';

/** How many tracks ahead of the current one are downloaded in the background. */
const PREFETCH_COUNT = 1;

type PlayerPrefetchOptions = {
  readonly queue: readonly Track[];
  readonly currentTrack: Track | null;
  readonly playbackMode: PlaybackMode;
};

/** Keeps the tracks after the current one prefetched while the network and preference allow. */
export function usePlayerPrefetch({
  queue,
  currentTrack,
  playbackMode,
}: PlayerPrefetchOptions): void {
  const isPrefetchNetwork = usePrefetchNetwork();
  const isPrefetchEnabled = useSyncExternalStore(
    subscribeToPrefetchPreference,
    getPrefetchEnabled,
    getPrefetchEnabled,
  );
  const cacheLimitBytes = useSyncExternalStore(
    subscribeToCacheLimit,
    getCacheLimitBytes,
    getCacheLimitBytes,
  );
  const prefetcher = useMemo(() => createTrackPrefetcher(), []);

  useEffect(() => {
    void loadPrefetchEnabled().catch((error: unknown) =>
      console.warn('Failed to load prefetch preference', error),
    );
    void loadCacheLimit().catch((error: unknown) =>
      console.warn('Failed to load cache size', error),
    );
  }, []);

  useEffect(() => {
    const ahead = currentTrack
      ? tracksToPrefetch(queue, currentTrack.id, {
          count: PREFETCH_COUNT,
          playbackMode,
          isAllowed: isPrefetchEnabled && isPrefetchNetwork,
          cacheLimitBytes: cacheLimitBytes ?? DEFAULT_CACHE_LIMIT_BYTES,
        })
      : EMPTY_TRACKS;
    // Also trims the cache, so a smaller size takes effect as soon as it is chosen.
    prefetcher.update(currentTrack, ahead);
  }, [
    cacheLimitBytes,
    currentTrack,
    isPrefetchEnabled,
    isPrefetchNetwork,
    playbackMode,
    prefetcher,
    queue,
  ]);

  useEffect(() => () => prefetcher.stop(), [prefetcher]);
}
