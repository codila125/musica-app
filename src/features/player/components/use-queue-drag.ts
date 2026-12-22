import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { moveTrackToIndex } from '@/features/player/queue.service';
import type { Track } from '@/shared/types/track';

import type { QueueDragHandlers } from './QueueTrackRow';
import { placeDraggedRow } from './queue-drag';
import { useQueueAutoScroll } from './use-queue-auto-scroll';

type QueueDragInput = {
  readonly tracks: readonly Track[];
  readonly onReorder?: (track: Track, targetIndex: number) => void;
};

type ActiveDrag = {
  readonly trackId: string;
  readonly originIndex: number;
  /** How far the finger has moved. */
  readonly moved: number;
  /** How far the list has scrolled under it. */
  readonly scrolled: number;
};

type QueueDragState = {
  /** The queue as it looks mid-drag. */
  readonly displayTracks: readonly Track[];
  readonly draggedTrackId: string | null;
  readonly dragOffsetY: number;
  readonly handlers?: QueueDragHandlers;
  readonly autoScroll: ReturnType<typeof useQueueAutoScroll>;
};

/** Moves a queue row with the finger, making room for it as it goes. */
export function useQueueDrag({ tracks, onReorder }: QueueDragInput): QueueDragState {
  const [displayTracks, setDisplayTracks] = useState(tracks);
  const [lifted, setLifted] = useState<{ id: string; offsetY: number } | null>(null);
  const displayTracksRef = useRef(tracks);
  const dragRef = useRef<ActiveDrag | null>(null);

  const moveTrack = useCallback((trackId: string, targetIndex: number): boolean => {
    const moved = moveTrackToIndex(displayTracksRef.current, trackId, targetIndex);
    if (moved === displayTracksRef.current) return false;
    displayTracksRef.current = moved;
    setDisplayTracks(moved);
    return true;
  }, []);

  const carry = useCallback(
    (change: Partial<Pick<ActiveDrag, 'moved' | 'scrolled'>>): void => {
      if (!dragRef.current) return;
      const drag = { ...dragRef.current, ...change };
      dragRef.current = drag;
      const { index, offset } = placeDraggedRow({
        originIndex: drag.originIndex,
        distance: drag.moved + drag.scrolled,
        count: displayTracksRef.current.length,
      });
      moveTrack(drag.trackId, index);
      setLifted({ id: drag.trackId, offsetY: offset });
    },
    [moveTrack],
  );

  const autoScroll = useQueueAutoScroll((distance) =>
    carry({ scrolled: (dragRef.current?.scrolled ?? 0) + distance }),
  );
  const { watch, stop } = autoScroll;

  useEffect(() => {
    displayTracksRef.current = tracks;
    dragRef.current = null;
    setDisplayTracks(tracks);
    setLifted(null);
    stop();
  }, [stop, tracks]);

  const handlers = useMemo<QueueDragHandlers | undefined>(() => {
    if (!onReorder) return undefined;
    return {
      onStart: (trackId, pageY) => {
        const originIndex = displayTracksRef.current.findIndex(({ id }) => id === trackId);
        if (originIndex === -1) return;
        dragRef.current = { trackId, originIndex, moved: 0, scrolled: 0 };
        setLifted({ id: trackId, offsetY: 0 });
        watch(pageY);
      },
      onMove: (trackId, { distance, pageY }) => {
        if (dragRef.current?.trackId !== trackId) return;
        carry({ moved: distance });
        watch(pageY);
      },
      onEnd: (trackId) => {
        const drag = dragRef.current;
        dragRef.current = null;
        setLifted(null);
        stop();
        if (drag?.trackId !== trackId) return;
        const targetIndex = displayTracksRef.current.findIndex(({ id }) => id === trackId);
        const track = displayTracksRef.current[targetIndex];
        if (track && targetIndex !== drag.originIndex) onReorder(track, targetIndex);
      },
      onAccessibleMove: (trackId, direction) => {
        const currentIndex = displayTracksRef.current.findIndex(({ id }) => id === trackId);
        const targetIndex = currentIndex + direction;
        if (currentIndex === -1 || !moveTrack(trackId, targetIndex)) return;
        const track = displayTracksRef.current[targetIndex];
        if (track) onReorder(track, targetIndex);
      },
    };
  }, [carry, moveTrack, onReorder, stop, watch]);

  return {
    displayTracks,
    draggedTrackId: lifted?.id ?? null,
    dragOffsetY: lifted?.offsetY ?? 0,
    handlers,
    autoScroll,
  };
}
