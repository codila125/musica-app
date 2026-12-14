import { type RefObject, useCallback, useRef, useState } from 'react';
import { createRoundDrawer, EMPTY_TRACKS, extendWithRounds } from '@/features/player/queue.service';
import type { Track } from '@/shared/types/track';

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
  /**
   * `playbackTracksOf`, extended with the new round once the playing track is its last, and
   * committed to the source's playback order.
   */
  readonly continuedQueue: (sourceKey: SourceKey) => readonly Track[];
  /**
   * `count` tracks after `trackId` in the order `continuedQueue` would commit, followed by the
   * rounds that will continue it, so a short queue still fills them. Not committed.
   */
  readonly drawUpcoming: (sourceKey: SourceKey, trackId: string, count: number) => readonly Track[];
};

/** Continues a source's queue into new rounds with one stable order, visible as soon as it is committed. */
export function useQueueContinuation<SourceKey>({
  queues,
  currentTrackRef,
  updatePlaybackTracks,
}: QueueContinuationOptions<SourceKey>): QueueContinuationControls<SourceKey> {
  // Each round is drawn once per queue order, so the native window and a later commit agree.
  const [drawRound] = useState(createRoundDrawer);
  // A load issued in the same tick as a commit (in-app Next, auto-advance, a native forward move)
  // must see the new round, but `queues` only shows it after the re-render. The overlay is tied
  // to the exact queue object it was committed over, so any re-render or re-registration ends it.
  const committedRef = useRef<{
    readonly queue: ContinuableQueue;
    readonly playbackTracks: readonly Track[];
  } | null>(null);

  const latestQueue = useCallback(
    (sourceKey: SourceKey): ContinuableQueue | undefined => {
      const queue = queues.get(sourceKey);
      const committed = committedRef.current;
      if (!queue || committed?.queue !== queue) return queue;
      return { ...queue, playbackTracks: committed.playbackTracks };
    },
    [queues],
  );

  const playbackTracksOf = useCallback(
    (sourceKey: SourceKey): readonly Track[] =>
      latestQueue(sourceKey)?.playbackTracks ?? EMPTY_TRACKS,
    [latestQueue],
  );

  // `playbackTracksOf`, extended with the new round once the playing track is its last.
  const drawContinuedQueue = useCallback(
    (sourceKey: SourceKey): readonly Track[] => {
      const queue = latestQueue(sourceKey);
      if (!queue) return EMPTY_TRACKS;
      const isLastPlaying = queue.playbackTracks.at(-1)?.id === currentTrackRef.current?.id;
      return isLastPlaying ? drawRound(queue.playbackTracks, queue.tracks) : queue.playbackTracks;
    },
    [currentTrackRef, drawRound, latestQueue],
  );

  const continuedQueue = useCallback(
    (sourceKey: SourceKey): readonly Track[] => {
      const queue = queues.get(sourceKey);
      const playbackTracks = drawContinuedQueue(sourceKey);
      if (queue && playbackTracks !== latestQueue(sourceKey)?.playbackTracks) {
        committedRef.current = { queue, playbackTracks };
      }
      updatePlaybackTracks(sourceKey, () => playbackTracks);
      return playbackTracks;
    },
    [drawContinuedQueue, latestQueue, queues, updatePlaybackTracks],
  );

  const drawUpcoming = useCallback(
    (sourceKey: SourceKey, trackId: string, count: number): readonly Track[] => {
      const queue = latestQueue(sourceKey);
      const order = drawContinuedQueue(sourceKey);
      const index = order.findIndex((track) => track.id === trackId);
      if (!queue || index === -1) return EMPTY_TRACKS;

      const end = index + 1 + count;
      return extendWithRounds(order, end, (basis) => drawRound(basis, queue.tracks)).slice(
        index + 1,
        end,
      );
    },
    [drawContinuedQueue, drawRound, latestQueue],
  );

  return { playbackTracksOf, continuedQueue, drawUpcoming };
}
