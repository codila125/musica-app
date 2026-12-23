import { type RefObject, useCallback, useState } from 'react';
import { createRoundDrawer, EMPTY_TRACKS, extendWithRounds } from '@/features/player/queue.service';
import type { Track } from '@/shared/types/track';

type ContinuableQueue = {
  readonly tracks: readonly Track[];
  readonly playbackTracks: readonly Track[];
};

type QueueContinuationOptions<SourceKey> = {
  /** The queues as of this tick, so a load right after a change already sees it. */
  readonly queuesRef: RefObject<ReadonlyMap<SourceKey, ContinuableQueue>>;
  /** The playing track. Every continuation is drawn from it, whichever track a caller asks about. */
  readonly currentTrackRef: RefObject<Track | null>;
  readonly commitOrder: (sourceKey: SourceKey, playbackTracks: readonly Track[]) => void;
};

type QueueContinuationControls<SourceKey> = {
  /**
   * The source's playback order, extended with the new round once the playing track is its last,
   * and committed.
   */
  readonly continuedQueue: (sourceKey: SourceKey) => readonly Track[];
  /**
   * `count` tracks after `trackId` in the order `continuedQueue` would commit, followed by the
   * rounds that will continue it, so a short queue still fills them. Not committed.
   */
  readonly drawUpcoming: (sourceKey: SourceKey, trackId: string, count: number) => readonly Track[];
};

/** Continues a source's queue into new rounds with one stable order. */
export function useQueueContinuation<SourceKey>({
  queuesRef,
  currentTrackRef,
  commitOrder,
}: QueueContinuationOptions<SourceKey>): QueueContinuationControls<SourceKey> {
  // Each round is drawn once per queue order, so the native window and a later commit agree.
  const [drawRound] = useState(createRoundDrawer);

  // The playback order, extended with the new round once the playing track is its last.
  const drawContinuedQueue = useCallback(
    (sourceKey: SourceKey): readonly Track[] => {
      const queue = queuesRef.current.get(sourceKey);
      if (!queue) return EMPTY_TRACKS;
      const isLastPlaying = queue.playbackTracks.at(-1)?.id === currentTrackRef.current?.id;
      return isLastPlaying ? drawRound(queue.playbackTracks, queue.tracks) : queue.playbackTracks;
    },
    [currentTrackRef, drawRound, queuesRef],
  );

  const continuedQueue = useCallback(
    (sourceKey: SourceKey): readonly Track[] => {
      const playbackTracks = drawContinuedQueue(sourceKey);
      commitOrder(sourceKey, playbackTracks);
      return playbackTracks;
    },
    [commitOrder, drawContinuedQueue],
  );

  const drawUpcoming = useCallback(
    (sourceKey: SourceKey, trackId: string, count: number): readonly Track[] => {
      const queue = queuesRef.current.get(sourceKey);
      const order = drawContinuedQueue(sourceKey);
      const index = order.findIndex((track) => track.id === trackId);
      if (!queue || index === -1) return EMPTY_TRACKS;

      const end = index + 1 + count;
      return extendWithRounds(order, end, (basis) => drawRound(basis, queue.tracks)).slice(
        index + 1,
        end,
      );
    },
    [drawContinuedQueue, drawRound, queuesRef],
  );

  return { continuedQueue, drawUpcoming };
}
