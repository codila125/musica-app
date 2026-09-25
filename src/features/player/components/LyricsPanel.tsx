import type { ReactNode } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FlatListProps } from 'react-native';
import {
  FlatList,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { ThemedText } from '@/shared/components/ThemedText';
import { Spacing } from '@/shared/theme';
import type { Track } from '@/shared/types/track';

const MIN_LYRICS_PANEL_HEIGHT = 72;
const MAX_LYRICS_PANEL_HEIGHT = 400;
const AUTO_SCROLL_EDGE_SIZE = 56;
const MAX_AUTO_SCROLL_SPEED = 420;
const MAX_AUTO_SCROLL_FRAME_MS = 32;

export function lyricsPanelHeight(contentHeight: number): number {
  if (!Number.isFinite(contentHeight) || contentHeight <= 0) {
    return MIN_LYRICS_PANEL_HEIGHT;
  }
  return Math.min(contentHeight, MAX_LYRICS_PANEL_HEIGHT);
}

export function lyricsPanelAutoScrollSpeed(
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

type LyricsPanelProps = {
  readonly lyrics?: string | null;
  readonly isLoading?: boolean;
  readonly scrollEnabled?: boolean;
  readonly dragPositionY?: number | null;
  readonly onAutoScroll?: (offsetDelta: number) => void;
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

export function LyricsPanel({
  lyrics,
  isLoading = false,
  scrollEnabled = true,
  dragPositionY = null,
  onAutoScroll,
  children,
  list,
}: LyricsPanelProps) {
  const [contentHeight, setContentHeight] = useState(0);
  const viewportRef = useRef<View>(null);
  const scrollViewRef = useRef<ScrollView>(null);
  const flatListRef = useRef<FlatList<Track>>(null);
  const isVirtualized = list !== undefined;
  const viewportTopRef = useRef(0);
  const viewportHeightRef = useRef(0);
  const contentHeightRef = useRef(0);
  const scrollOffsetRef = useRef(0);
  const dragPositionYRef = useRef(dragPositionY);
  const isDragging = dragPositionY !== null;
  dragPositionYRef.current = dragPositionY;
  const text = isLoading ? 'Loading lyrics…' : lyrics?.trim() || 'No lyrics found';

  const handleViewportLayout = useCallback((event: LayoutChangeEvent): void => {
    viewportHeightRef.current = event.nativeEvent.layout.height;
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
        const speed = lyricsPanelAutoScrollSpeed(pageY, viewportTopRef.current, viewportHeight);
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
      testID="lyrics-panel"
      onLayout={handleViewportLayout}
      style={styles.panel}
    >
      {list ? (
        <FlatList
          {...list}
          ref={flatListRef}
          testID="lyrics-scroll"
          initialNumToRender={8}
          windowSize={11}
          scrollEnabled={scrollEnabled}
          showsVerticalScrollIndicator
          style={{ height: lyricsPanelHeight(contentHeight) }}
          contentContainerStyle={styles.content}
          onContentSizeChange={handleContentSizeChange}
          onScroll={handleScroll}
        />
      ) : (
        <ScrollView
          ref={scrollViewRef}
          testID="lyrics-scroll"
          nestedScrollEnabled
          scrollEnabled={scrollEnabled}
          showsVerticalScrollIndicator
          style={{ height: lyricsPanelHeight(contentHeight) }}
          contentContainerStyle={styles.content}
          onContentSizeChange={handleContentSizeChange}
          onScroll={handleScroll}
        >
          {children ?? (
            <ThemedText type="small" style={styles.text}>
              {text}
            </ThemedText>
          )}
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
  text: {
    textAlign: 'center',
  },
});
