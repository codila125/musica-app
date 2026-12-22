import { type ReactElement, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { Glyph } from '@/shared/components/Glyph';
import { arrive } from '@/shared/motion/motion';
import type { ThemeColor } from '@/shared/theme';

const SWAP_MS = 180;
const HIDDEN_SCALE = 0.6;

type PlayPauseGlyphProps = {
  readonly isPlaying: boolean;
  readonly size: number;
  readonly color: ThemeColor;
};

/** Play and pause, one growing in as the other shrinks away. */
export function PlayPauseGlyph({ isPlaying, size, color }: PlayPauseGlyphProps): ReactElement {
  const pauseShown = useSharedValue(isPlaying ? 1 : 0);

  useEffect(() => {
    pauseShown.set(withTiming(isPlaying ? 1 : 0, arrive(SWAP_MS)));
  }, [isPlaying, pauseShown]);

  const pause = useAnimatedStyle(() => swapStyle(pauseShown, true));
  const play = useAnimatedStyle(() => swapStyle(pauseShown, false));

  return (
    <View style={{ width: size, height: size }}>
      <Animated.View style={[StyleSheet.absoluteFill, pause]}>
        <Glyph name="pause" size={size} color={color} />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, play]}>
        <Glyph name="play" size={size} color={color} />
      </Animated.View>
    </View>
  );
}

function swapStyle(
  pauseShown: SharedValue<number>,
  isPause: boolean,
): { opacity: number; transform: { scale: number }[] } {
  'worklet';
  const shown = isPause ? pauseShown.get() : 1 - pauseShown.get();
  return { opacity: shown, transform: [{ scale: HIDDEN_SCALE + (1 - HIDDEN_SCALE) * shown }] };
}
