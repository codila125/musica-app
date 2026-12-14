import { type Dispatch, type RefObject, type SetStateAction, useCallback, useState } from 'react';
import type { PlaybackMode } from '@/features/player/player.service';
import { tracksMatch } from '@/features/player/queue.service';
import type { Track } from '@/shared/types/track';
import { shuffle } from '@/shared/utils/shuffle';

export type PlayerSourceKey = string | null;

export type QueueState = {
  readonly tracks: readonly Track[];
  readonly playbackMode: PlaybackMode;
  readonly playbackTracks: readonly Track[];
};

export type QueueRegistry = {
  readonly queues: ReadonlyMap<PlayerSourceKey, QueueState>;
  readonly setQueues: Dispatch<SetStateAction<ReadonlyMap<PlayerSourceKey, QueueState>>>;
  readonly activeSourceKey: PlayerSourceKey;
  readonly setActiveSourceKey: Dispatch<SetStateAction<PlayerSourceKey>>;
  readonly registerQueue: (
    sourceKey: PlayerSourceKey,
    tracks: readonly Track[],
    playbackMode: PlaybackMode,
  ) => void;
  readonly releaseQueue: (sourceKey: PlayerSourceKey) => void;
  readonly activateQueue: (sourceKey: PlayerSourceKey) => void;
  readonly updatePlaybackTracks: (
    sourceKey: PlayerSourceKey,
    update: (queue: QueueState) => readonly Track[],
  ) => void;
};

/** Each screen's registered queue, and which screen's queue is in focus. */
export function useQueueRegistry(currentSourceKeyRef: RefObject<PlayerSourceKey>): QueueRegistry {
  const [queues, setQueues] = useState<ReadonlyMap<PlayerSourceKey, QueueState>>(() => new Map());
  const [activeSourceKey, setActiveSourceKey] = useState<PlayerSourceKey>(null);

  const registerQueue = useCallback(
    (sourceKey: PlayerSourceKey, tracks: readonly Track[], playbackMode: PlaybackMode): void => {
      setQueues((currentQueues) => {
        const currentQueue = currentQueues.get(sourceKey);
        if (
          currentQueue &&
          currentQueue.playbackMode === playbackMode &&
          tracksMatch(currentQueue.tracks, tracks)
        ) {
          return currentQueues;
        }

        const nextQueues = new Map(currentQueues);
        nextQueues.set(sourceKey, {
          tracks,
          playbackMode,
          playbackTracks: playbackMode === 'shuffle' ? shuffle(tracks) : tracks,
        });
        return nextQueues;
      });
    },
    [],
  );

  const releaseQueue = useCallback(
    (sourceKey: PlayerSourceKey): void => {
      if (currentSourceKeyRef.current === sourceKey) return;

      setQueues((currentQueues) => {
        if (!currentQueues.has(sourceKey)) return currentQueues;
        const nextQueues = new Map(currentQueues);
        nextQueues.delete(sourceKey);
        return nextQueues;
      });
    },
    [currentSourceKeyRef],
  );

  const activateQueue = useCallback((sourceKey: PlayerSourceKey): void => {
    setActiveSourceKey((currentSourceKey) =>
      currentSourceKey === sourceKey ? currentSourceKey : sourceKey,
    );
  }, []);

  const updatePlaybackTracks = useCallback(
    (sourceKey: PlayerSourceKey, update: (queue: QueueState) => readonly Track[]): void => {
      setQueues((currentQueues) => {
        const queue = currentQueues.get(sourceKey);
        if (!queue) return currentQueues;

        const playbackTracks = update(queue);
        if (playbackTracks === queue.playbackTracks) return currentQueues;

        const nextQueues = new Map(currentQueues);
        nextQueues.set(sourceKey, { ...queue, playbackTracks });
        return nextQueues;
      });
    },
    [],
  );

  return {
    queues,
    setQueues,
    activeSourceKey,
    setActiveSourceKey,
    registerQueue,
    releaseQueue,
    activateQueue,
    updatePlaybackTracks,
  };
}
