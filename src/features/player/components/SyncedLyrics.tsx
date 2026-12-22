import { type ReactElement, useEffect, useRef, useState } from 'react';
import {
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  StyleSheet,
} from 'react-native';
import Animated, {
  cancelAnimation,
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { usePlayerProgress } from '@/features/player/hooks/use-player';
import { activeLineIndex } from '@/features/player/synced-lyrics.service';
import type { LyricLine as TimedLine } from '@/lib/lrc';
import { arrive } from '@/shared/motion/motion';

import { followOffset } from './follow-offset';
import { LINE_MOVE_MS, LyricLine } from './LyricLine';
import type { PlayerLayout } from './player-layout';

/** How long the lyrics stay where the listener scrolled them before following again. */
const FOLLOW_PAUSE_MS = 4000;

type SyncedLyricsProps = {
  readonly lines: readonly TimedLine[];
  readonly look: PlayerLayout['lyrics'];
  readonly padding: number;
};

/** Lyrics that move up a line at a time with the song. */
export function SyncedLyrics({ lines, look, padding }: SyncedLyricsProps): ReactElement {
  const { currentTime } = usePlayerProgress();
  const isMotionReduced = useReducedMotion();
  const activeIndex = activeLineIndex(lines, currentTime);
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const scrollTarget = useSharedValue(0);
  const scrollOffsetRef = useRef(0);
  const lastTouchedAtRef = useRef(Number.NEGATIVE_INFINITY);
  const lineCentresRef = useRef(new Map<number, number>());
  const [activeCentre, setActiveCentre] = useState<number | null>(null);
  const [viewportHeight, setViewportHeight] = useState(0);

  useAnimatedReaction(
    () => scrollTarget.get(),
    (offset, previous) => {
      if (previous !== null && offset !== previous) scrollTo(scrollRef, 0, offset, false);
    },
  );

  useEffect(() => {
    setActiveCentre(lineCentresRef.current.get(activeIndex) ?? null);
  }, [activeIndex]);

  useEffect(() => {
    if (activeCentre === null || viewportHeight === 0) return;
    if (Date.now() - lastTouchedAtRef.current < FOLLOW_PAUSE_MS) return;
    // The listener may have scrolled since the last move.
    scrollTarget.set(scrollOffsetRef.current);
    scrollTarget.set(
      withTiming(
        followOffset(activeCentre, viewportHeight),
        arrive(isMotionReduced ? 0 : LINE_MOVE_MS),
      ),
    );
  }, [activeCentre, isMotionReduced, scrollTarget, viewportHeight]);

  const handleTouch = (): void => {
    lastTouchedAtRef.current = Date.now();
    cancelAnimation(scrollTarget);
  };
  const handleScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>): void => {
    scrollOffsetRef.current = nativeEvent.contentOffset.y;
  };
  const handleLineLayout = (index: number, { nativeEvent }: LayoutChangeEvent): void => {
    const { y, height } = nativeEvent.layout;
    const centre = y + height / 2;
    lineCentresRef.current.set(index, centre);
    if (index === activeIndex) setActiveCentre(centre);
  };

  return (
    <Animated.ScrollView
      ref={scrollRef}
      testID="lyrics-scroll"
      showsVerticalScrollIndicator={false}
      onLayout={(event) => setViewportHeight(event.nativeEvent.layout.height)}
      onScroll={handleScroll}
      onScrollBeginDrag={handleTouch}
      onScrollEndDrag={handleTouch}
      scrollEventThrottle={16}
      style={styles.scroll}
      contentContainerStyle={{
        paddingHorizontal: padding,
        paddingTop: 12,
        // Lets the last line rise as high as the others.
        paddingBottom: viewportHeight * 0.6,
      }}
    >
      {lines.map((line, index) => (
        <LyricLine
          // biome-ignore lint/suspicious/noArrayIndexKey: lines never move, and two can share a timing and text
          key={index}
          text={line.text}
          look={look}
          moment={index === activeIndex ? 'now' : index < activeIndex ? 'past' : 'coming'}
          onLayout={(event) => handleLineLayout(index, event)}
        />
      ))}
    </Animated.ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
});
