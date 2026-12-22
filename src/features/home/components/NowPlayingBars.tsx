import { type ReactElement, useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { Surface } from '@/shared/components/Surface';
import { useAmbientLoop } from '@/shared/motion/ambient-motion';

const DANCE_MS = 8400;
/** Different numbers of beats in one dance, so the bars never move together. */
const BARS = [
  { height: 9, beats: 20 },
  { height: 17, beats: 16 },
  { height: 12, beats: 18 },
] as const;
const LOWEST_SCALE = 0.4;
const SETTLE_MS = 300;

type NowPlayingBarsProps = {
  readonly isPlaying: boolean;
};

/** Three small bars marking the current song. They dance while it plays and rest otherwise. */
export function NowPlayingBars({ isPlaying }: NowPlayingBarsProps): ReactElement {
  const dance = useAmbientLoop(isPlaying, DANCE_MS);
  const isResting = useReducedMotion() || !isPlaying;
  const [rest] = useState(() => new Animated.Value(isResting ? 1 : 0));

  useEffect(() => {
    Animated.timing(rest, {
      toValue: isResting ? 1 : 0,
      duration: SETTLE_MS,
      isInteraction: false,
      useNativeDriver: true,
    }).start();
  }, [isResting, rest]);

  return (
    <View accessible accessibilityLabel={isPlaying ? 'Playing' : 'Paused'} style={styles.bars}>
      {BARS.map((bar) => (
        <Bar key={bar.height} {...bar} dance={dance} rest={rest} />
      ))}
    </View>
  );
}

type BarProps = {
  readonly height: number;
  readonly beats: number;
  readonly dance: Animated.Value;
  /** 1 while the bars stand still at their full height. */
  readonly rest: Animated.Value;
};

function Bar({ height, beats, dance, rest }: BarProps): ReactElement {
  const stops = Array.from({ length: beats + 1 }, (_, beat) => beat);
  const sunk = dance.interpolate({
    inputRange: stops.map((beat) => beat / beats),
    outputRange: stops.map((beat) => (beat % 2 === 0 ? 0 : 1 - LOWEST_SCALE)),
  });
  const moving = rest.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  const scaleY = Animated.subtract(1, Animated.multiply(sunk, moving));

  return (
    <Animated.View style={[styles.bar, { height, transform: [{ scaleY }] }]}>
      <Surface material="sunSmall" style={styles.fill} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bars: {
    height: 17,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 3,
  },
  bar: {
    width: 3.5,
    transformOrigin: 'bottom',
  },
  fill: {
    flex: 1,
    borderRadius: 2,
  },
});
