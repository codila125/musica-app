import type { Track } from '@/shared/types/track';
import { cachedUri, cacheTrack, pruneCache } from './track-cache';
import { trackStorageKey } from './track-storage-key';

const MAX_PREFETCH_DOWNLOADS = 2;

type TrackPrefetcher = {
  readonly update: (currentTrack: Track | null, ahead: readonly Track[]) => void;
  readonly stop: () => void;
};

export function createTrackPrefetcher(): TrackPrefetcher {
  const running = new Map<string, AbortController>();
  let pending: readonly Track[] = [];
  let keepTracks: readonly Track[] = [];

  function drain(): void {
    while (running.size < MAX_PREFETCH_DOWNLOADS && pending.length > 0) {
      const index = pending.findIndex((track) => !running.has(trackStorageKey(track)));
      if (index === -1) return;
      const track = pending[index];
      pending = [...pending.slice(0, index), ...pending.slice(index + 1)];
      if (!track || cachedUri(track)) continue;
      const key = trackStorageKey(track);
      const controller = new AbortController();
      running.set(key, controller);
      void cacheTrack(track, { signal: controller.signal })
        .finally(() => {
          running.delete(key);
          drain();
          pruneCache(keepTracks);
        })
        .catch((error: unknown) => {
          console.warn('Failed to prefetch track', error);
        });
    }
  }

  function update(currentTrack: Track | null, ahead: readonly Track[]): void {
    keepTracks = currentTrack ? [currentTrack, ...ahead] : [];
    const wanted = new Set(ahead.map(trackStorageKey));
    for (const [key, controller] of running) {
      if (!wanted.has(key)) controller.abort();
    }
    pending = ahead.filter((track) => {
      const controller = running.get(trackStorageKey(track));
      return !controller || controller.signal.aborted;
    });
    pruneCache(keepTracks);
    drain();
  }

  function stop(): void {
    update(null, []);
  }

  return { update, stop };
}
