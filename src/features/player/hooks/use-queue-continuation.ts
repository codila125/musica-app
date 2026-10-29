import { type RefObject, useCallback, useRef } from 'react';

import type { Track } from '@/shared/types/track';
import { continueQueueOnce, EMPTY_TRACKS, type QueueContinuation } from '../queue.service';

type ContinuableQueue = {
  readonly tracks: readonly Track[];
  readonly playbackTracks: readonly Track[];
};

type QueueContinuationOptions<SourceKey> = {
  readonly queues: ReadonlyMap<SourceKey, ContinuableQueue>;
  /** The playing track. Every continuation is drawn from it, whichever track a caller asks about. */
  readonly currentTrackRef: RefObject<Track | null>;
  readonly updatePlaybackTracks: (sourceKey: SourceKey, update: () => readonly Track[]) => void;
};

type QueueContinuationControls<SourceKey> = {
  /** The source's playback order, including a new round committed in this tick but not yet rendered. */
  readonly playbackTracksOf: (sourceKey: SourceKey) => readonly Track[];
  /** `playbackTracksOf`, extended with a new round once the playing track is its last. Not committed. */
  readonly drawContinuedQueue: (sourceKey: SourceKey) => readonly Track[];
  /** `drawContinuedQueue`, committed to the source's playback order. */
  readonly continuedQueue: (sourceKey: SourceKey) => readonly Track[];
};

/** Continues a source's queue into new rounds with one stable order, visible as soon as it is committed. */
export function useQueueContinuation<SourceKey>({
  queues,
  currentTrackRef,
  updatePlaybackTracks,
}: QueueContinuationOptions<SourceKey>): QueueContinuationControls<SourceKey> {
  // Drawn once per queue state, so the native window's next entry and a later commit agree.
  const drawnRef = useRef<QueueContinuation | null>(null);
  // A load issued in the same tick as a commit (in-app Next, auto-advance, a native forward move)
  // must see the new round, but `queues` only shows it after the re-render.
  const committedRef = useRef<QueueContinuation | null>(null);

  const latestQueue = useCallback(
    (sourceKey: SourceKey): ContinuableQueue | undefined => {
      const queue = queues.get(sourceKey);
      const committed = committedRef.current;
      if (!queue || committed?.basis !== queue.playbackTracks) return queue;
      return { ...queue, playbackTracks: committed.tracks };
    },
    [queues],
  );

  const playbackTracksOf = useCallback(
    (sourceKey: SourceKey): readonly Track[] =>
      latestQueue(sourceKey)?.playbackTracks ?? EMPTY_TRACKS,
    [latestQueue],
  );

  const drawContinuedQueue = useCallback(
    (sourceKey: SourceKey): readonly Track[] => {
      const queue = latestQueue(sourceKey);
      const trackId = currentTrackRef.current?.id;
      if (!queue || !trackId) return queue?.playbackTracks ?? EMPTY_TRACKS;

      drawnRef.current = continueQueueOnce(drawnRef.current, queue, trackId);
      return drawnRef.current.tracks;
    },
    [currentTrackRef, latestQueue],
  );

  const continuedQueue = useCallback(
    (sourceKey: SourceKey): readonly Track[] => {
      const playbackTracks = drawContinuedQueue(sourceKey);
      const drawn = drawnRef.current;
      if (drawn?.tracks === playbackTracks && drawn.tracks !== drawn.basis) {
        committedRef.current = drawn;
      }
      updatePlaybackTracks(sourceKey, () => playbackTracks);
      return playbackTracks;
    },
    [drawContinuedQueue, updatePlaybackTracks],
  );

  return { playbackTracksOf, drawContinuedQueue, continuedQueue };
}
