import type { ReactElement, ReactNode } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FlatListProps, ScrollViewInstance, ViewInstance } from 'react-native';
import {
  FlatList,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { Spacing } from '@/shared/theme';
import type { Track } from '@/shared/types/track';

const MIN_PANEL_HEIGHT = 72;
const MAX_PANEL_HEIGHT = 400;
const AUTO_SCROLL_EDGE_SIZE = 56;
const MAX_AUTO_SCROLL_SPEED = 420;
const MAX_AUTO_SCROLL_FRAME_MS = 32;
/** How long the panel stays where the listener scrolled it before following again. */
const FOLLOW_PAUSE_MS = 4000;

export function scrollPanelHeight(contentHeight: number): number {
  if (!Number.isFinite(contentHeight) || contentHeight <= 0) {
    return MIN_PANEL_HEIGHT;
  }
  return Math.min(contentHeight, MAX_PANEL_HEIGHT);
}

export function scrollPanelAutoScrollSpeed(
  pageY: number,
  viewportTop: number,
  viewportHeight: number,
): number {
  if (
    !Number.isFinite(pageY) ||
    !Number.isFinite(viewportTop) ||
    !Number.isFinite(viewportHeight) ||
    viewportHeight <= 0
  ) {
    return 0;
  }

  const edgeSize = Math.min(AUTO_SCROLL_EDGE_SIZE, viewportHeight / 2);
  const distanceFromTop = pageY - viewportTop;
  if (distanceFromTop < edgeSize) {
    return -MAX_AUTO_SCROLL_SPEED * Math.min(1, (edgeSize - distanceFromTop) / edgeSize);
  }

  const distanceFromBottom = viewportTop + viewportHeight - pageY;
  if (distanceFromBottom < edgeSize) {
    return MAX_AUTO_SCROLL_SPEED * Math.min(1, (edgeSize - distanceFromBottom) / edgeSize);
  }
  return 0;
}

type ScrollPanelProps = {
  readonly scrollEnabled?: boolean;
  readonly dragPositionY?: number | null;
  readonly onAutoScroll?: (offsetDelta: number) => void;
  /** A height within the content to keep centred, such as the line being sung. */
  readonly followedOffset?: number | null;
  readonly children?: ReactNode;
  readonly list?: Pick<
    FlatListProps<Track>,
    | 'data'
    | 'getItemLayout'
    | 'keyExtractor'
    | 'ListEmptyComponent'
    | 'ListHeaderComponent'
    | 'renderItem'
  >;
};

export function ScrollPanel({
  scrollEnabled = true,
  dragPositionY = null,
  onAutoScroll,
  followedOffset = null,
  children,
  list,
}: ScrollPanelProps): ReactElement {
  const [contentHeight, setContentHeight] = useState(0);
  const viewportRef = useRef<ViewInstance>(null);
  const scrollViewRef = useRef<ScrollViewInstance>(null);
  const flatListRef = useRef<FlatList<Track>>(null);
  const isVirtualized = list !== undefined;
  const viewportTopRef = useRef(0);
  const viewportHeightRef = useRef(0);
  const contentHeightRef = useRef(0);
  const scrollOffsetRef = useRef(0);
  const dragPositionYRef = useRef(dragPositionY);
  const lastTouchedAtRef = useRef(0);
  const isDragging = dragPositionY !== null;
  dragPositionYRef.current = dragPositionY;

  const handleViewportLayout = useCallback((event: LayoutChangeEvent): void => {
    viewportHeightRef.current = event.nativeEvent.layout.height;
    // biome-ignore lint/complexity/useMaxParams: React Native fixes the measureInWindow callback to four arguments.
    viewportRef.current?.measureInWindow((_x, y, _width, height) => {
      viewportTopRef.current = y;
      viewportHeightRef.current = height || viewportHeightRef.current;
    });
  }, []);

  const handleContentSizeChange = useCallback((_width: number, height: number): void => {
    contentHeightRef.current = height;
    setContentHeight(height);
  }, []);

  const handleScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>): void => {
    scrollOffsetRef.current = event.nativeEvent.contentOffset.y;
  }, []);

  const handleTouchScroll = useCallback((): void => {
    lastTouchedAtRef.current = Date.now();
  }, []);

  useEffect(() => {
    if (followedOffset === null) return;
    if (Date.now() - lastTouchedAtRef.current < FOLLOW_PAUSE_MS) return;
    const top = Math.max(0, followedOffset - scrollPanelHeight(contentHeight) / 2);
    scrollViewRef.current?.scrollTo({ y: top, animated: true });
  }, [contentHeight, followedOffset]);

  useEffect(() => {
    if (!isDragging) return;

    let animationFrame = 0;
    let previousFrameTime: number | null = null;
    const autoScroll = (frameTime: number): void => {
      const pageY = dragPositionYRef.current;
      const viewportHeight = viewportHeightRef.current;
      const frameDuration =
        previousFrameTime === null
          ? 0
          : Math.min(frameTime - previousFrameTime, MAX_AUTO_SCROLL_FRAME_MS);
      previousFrameTime = frameTime;

      if (pageY !== null && viewportHeight > 0 && frameDuration > 0) {
        const speed = scrollPanelAutoScrollSpeed(pageY, viewportTopRef.current, viewportHeight);
        const currentOffset = scrollOffsetRef.current;
        const maximumOffset = Math.max(0, contentHeightRef.current - viewportHeight);
        const nextOffset = Math.max(
          0,
          Math.min(maximumOffset, currentOffset + (speed * frameDuration) / 1000),
        );
        const offsetDelta = nextOffset - currentOffset;

        if (offsetDelta !== 0) {
          scrollOffsetRef.current = nextOffset;
          if (isVirtualized) {
            flatListRef.current?.scrollToOffset({ offset: nextOffset, animated: false });
          } else {
            scrollViewRef.current?.scrollTo({ y: nextOffset, animated: false });
          }
          onAutoScroll?.(offsetDelta);
        }
      }

      animationFrame = requestAnimationFrame(autoScroll);
    };

    animationFrame = requestAnimationFrame(autoScroll);
    return () => cancelAnimationFrame(animationFrame);
  }, [isDragging, isVirtualized, onAutoScroll]);

  return (
    <View
      ref={viewportRef}
      testID="scroll-panel"
      onLayout={handleViewportLayout}
      style={styles.panel}
    >
      {list ? (
        <FlatList
          {...list}
          ref={flatListRef}
          testID="scroll-panel-scroll"
          initialNumToRender={8}
          windowSize={11}
          scrollEnabled={scrollEnabled}
          showsVerticalScrollIndicator
          style={{ height: scrollPanelHeight(contentHeight) }}
          contentContainerStyle={styles.content}
          onContentSizeChange={handleContentSizeChange}
          onScroll={handleScroll}
          scrollEventThrottle={16}
        />
      ) : (
        <ScrollView
          ref={scrollViewRef}
          testID="scroll-panel-scroll"
          nestedScrollEnabled
          scrollEnabled={scrollEnabled}
          showsVerticalScrollIndicator
          style={{ height: scrollPanelHeight(contentHeight) }}
          contentContainerStyle={styles.content}
          onContentSizeChange={handleContentSizeChange}
          onScroll={handleScroll}
          onScrollBeginDrag={handleTouchScroll}
          onScrollEndDrag={handleTouchScroll}
          scrollEventThrottle={16}
        >
          {children}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    alignSelf: 'stretch',
  },
  content: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
});
