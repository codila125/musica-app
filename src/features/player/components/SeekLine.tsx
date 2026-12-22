import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { useTheme } from '@/shared/hooks/use-theme';

import { HalfSun } from './HalfSun';
import { SeekTime } from './SeekTime';
import { clampShare } from './seek-curve';
import { type SeekProps, useSeek } from './use-seek';

const SUN_RADIUS = 14;
const LINE_WIDTH = 3;
const TOUCH_HEIGHT = 44;

type SeekLineProps = SeekProps & {
  /** Distance of the line from the left edge of the window. */
  readonly left: number;
  readonly width: number;
};

/** The song's length as a straight horizon, for the player panel on large screens. */
export function SeekLine({ left, width, trackId, onSeek }: SeekLineProps): ReactElement {
  const theme = useTheme();
  const { share, held, shownSeconds, duration, targetProps } = useSeek({
    trackId,
    onSeek,
    shareAt: (pageX) => clampShare((pageX - left) / width),
  });

  const elapsed = useAnimatedStyle(() => ({
    transform: [{ translateX: (share.get() - 1) * width }],
  }));
  const sun = useAnimatedStyle(() => ({
    transform: [
      { translateX: Math.max(SUN_RADIUS, share.get() * width) - SUN_RADIUS },
      { scale: 1 + held.get() * 0.2 },
    ],
  }));

  return (
    <View>
      <View {...targetProps} testID="playback-seek" style={[styles.touchArea, { width }]}>
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <View style={[styles.line, { backgroundColor: theme.track }]}>
            <Animated.View
              style={[StyleSheet.absoluteFill, { backgroundColor: theme.liked }, elapsed]}
            />
          </View>
          <Animated.View style={[styles.sun, sun]}>
            <HalfSun radius={SUN_RADIUS} />
            <View style={[styles.glint, styles.wideGlint, { backgroundColor: theme.text }]} />
            <View style={[styles.glint, styles.shortGlint, { backgroundColor: theme.text }]} />
          </Animated.View>
        </View>
      </View>
      <View style={styles.times}>
        <SeekTime testID="playback-start-time" seconds={shownSeconds} align="left" />
        <SeekTime seconds={duration} align="right" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  touchArea: {
    height: TOUCH_HEIGHT,
  },
  line: {
    position: 'absolute',
    top: (TOUCH_HEIGHT - LINE_WIDTH) / 2,
    left: 0,
    right: 0,
    height: LINE_WIDTH,
    borderRadius: LINE_WIDTH / 2,
    overflow: 'hidden',
  },
  sun: {
    position: 'absolute',
    top: TOUCH_HEIGHT / 2 - SUN_RADIUS,
    left: 0,
    alignItems: 'center',
  },
  glint: {
    height: 2.5,
    borderRadius: 1.25,
  },
  wideGlint: {
    width: 18,
    marginTop: 5,
  },
  shortGlint: {
    width: 9,
    marginTop: 3.5,
  },
  times: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
});
