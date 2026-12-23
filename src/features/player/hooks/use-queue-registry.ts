import { type RefObject, useCallback, useRef, useState } from 'react';

import {
  createQueue,
  type QueueList,
  type QueueState,
  updateQueue,
} from '@/features/player/queue-state.service';
import type { Track } from '@/shared/types/track';

export type PlayerSourceKey = string | null;
type Queues = ReadonlyMap<PlayerSourceKey, QueueState>;

/** What plays, readable in the same tick in which it changed. */
export type PlayingRefs = {
  readonly trackRef: RefObject<Track | null>;
  readonly sourceKeyRef: RefObject<PlayerSourceKey>;
};

export type QueueRegistry = {
  readonly queues: Queues;
  /** The queues with every change of this tick, which `queues` only shows after a render. */
  readonly queuesRef: RefObject<Queues>;
  readonly registerQueue: (sourceKey: PlayerSourceKey, list: QueueList) => void;
  readonly releaseQueue: (sourceKey: PlayerSourceKey) => void;
  /** Drops every queue but this one. */
  readonly keepOnlyQueue: (sourceKey: PlayerSourceKey) => void;
  readonly changeQueue: (
    sourceKey: PlayerSourceKey,
    change: (queue: QueueState) => QueueState,
  ) => void;
};

/** Each screen's registered queue. */
export function useQueueRegistry({ trackRef, sourceKeyRef }: PlayingRefs): QueueRegistry {
  const [queues, setQueues] = useState<Queues>(() => new Map());
  const queuesRef = useRef(queues);

  const commit = useCallback((next: Queues): void => {
    queuesRef.current = next;
    setQueues(next);
  }, []);

  const setQueue = useCallback(
    (sourceKey: PlayerSourceKey, queue: QueueState): void => {
      if (queuesRef.current.get(sourceKey) === queue) return;
      commit(new Map(queuesRef.current).set(sourceKey, queue));
    },
    [commit],
  );

  const registerQueue = useCallback(
    (sourceKey: PlayerSourceKey, list: QueueList): void => {
      const queue = queuesRef.current.get(sourceKey);
      const playingId = sourceKeyRef.current === sourceKey ? (trackRef.current?.id ?? null) : null;
      setQueue(sourceKey, queue ? updateQueue(queue, list, playingId) : createQueue(list));
    },
    [setQueue, sourceKeyRef, trackRef],
  );

  const releaseQueue = useCallback(
    (sourceKey: PlayerSourceKey): void => {
      if (sourceKeyRef.current === sourceKey || !queuesRef.current.has(sourceKey)) return;
      const next = new Map(queuesRef.current);
      next.delete(sourceKey);
      commit(next);
    },
    [commit, sourceKeyRef],
  );

  const keepOnlyQueue = useCallback(
    (sourceKey: PlayerSourceKey): void => {
      const kept = queuesRef.current.get(sourceKey);
      if (queuesRef.current.size === (kept ? 1 : 0)) return;
      commit(kept ? new Map([[sourceKey, kept]]) : new Map());
    },
    [commit],
  );

  const changeQueue = useCallback(
    (sourceKey: PlayerSourceKey, change: (queue: QueueState) => QueueState): void => {
      const queue = queuesRef.current.get(sourceKey);
      if (queue) setQueue(sourceKey, change(queue));
    },
    [setQueue],
  );

  return { queues, queuesRef, registerQueue, releaseQueue, keepOnlyQueue, changeQueue };
}
