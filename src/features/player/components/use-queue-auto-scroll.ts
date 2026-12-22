import { type RefObject, useCallback, useEffect, useMemo, useRef } from 'react';
import type {
  FlatList,
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ViewInstance,
} from 'react-native';

import type { Track } from '@/shared/types/track';

import { autoScrollSpeed } from './auto-scroll-speed';
import { useLatest } from './use-latest';

const MAX_FRAME_MS = 32;

type QueueAutoScroll = {
  readonly viewportRef: RefObject<ViewInstance | null>;
  readonly listRef: RefObject<FlatList<Track> | null>;
  /** Starts watching a drag at this height, or follows it to a new one. */
  readonly watch: (pageY: number) => void;
  readonly stop: () => void;
  readonly onViewportLayout: (event: LayoutChangeEvent) => void;
  readonly onContentSizeChange: (width: number, height: number) => void;
  readonly onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
};

/** Scrolls the queue while a dragged row is held near its top or bottom edge. */
export function useQueueAutoScroll(onScrolled: (distance: number) => void): QueueAutoScroll {
  const viewportRef = useRef<ViewInstance>(null);
  const listRef = useRef<FlatList<Track>>(null);
  const viewport = useRef({ top: 0, height: 0 });
  const contentHeightRef = useRef(0);
  const offsetRef = useRef(0);
  const pointerRef = useRef<number | null>(null);
  const frameRef = useRef(0);
  const onScrolledLatest = useLatest(onScrolled);

  const stop = useCallback((): void => {
    pointerRef.current = null;
    cancelAnimationFrame(frameRef.current);
  }, []);
  useEffect(() => stop, [stop]);

  return useMemo(() => {
    const scrollBy = (wanted: number): void => {
      const furthest = Math.max(0, contentHeightRef.current - viewport.current.height);
      const offset = Math.max(0, Math.min(furthest, offsetRef.current + wanted));
      const distance = offset - offsetRef.current;
      if (distance === 0) return;
      offsetRef.current = offset;
      listRef.current?.scrollToOffset({ offset, animated: false });
      onScrolledLatest.current(distance);
    };
    const run = (previousTime: number | null): void => {
      frameRef.current = requestAnimationFrame((time) => {
        if (pointerRef.current === null) return;
        const elapsed = previousTime === null ? 0 : Math.min(time - previousTime, MAX_FRAME_MS);
        scrollBy((autoScrollSpeed(pointerRef.current, viewport.current) * elapsed) / 1000);
        run(time);
      });
    };
    return {
      viewportRef,
      listRef,
      watch: (pageY) => {
        const isStarting = pointerRef.current === null;
        pointerRef.current = pageY;
        if (isStarting) run(null);
      },
      stop,
      onViewportLayout: ({ nativeEvent }) => {
        viewport.current = { ...viewport.current, height: nativeEvent.layout.height };
        // biome-ignore lint/complexity/useMaxParams: React Native fixes the measureInWindow callback to four arguments.
        viewportRef.current?.measureInWindow((_x, top, _width, height) => {
          viewport.current = { top, height: height || viewport.current.height };
        });
      },
      onContentSizeChange: (_width, height) => {
        contentHeightRef.current = height;
      },
      onScroll: ({ nativeEvent }) => {
        offsetRef.current = nativeEvent.contentOffset.y;
      },
    };
  }, [onScrolledLatest, stop]);
}
