import { type ReactElement, useEffect } from 'react';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import type { ThemeColor } from '@/shared/theme';

import { Glyph } from './Glyph';

const TURN_MS = 900;

type SpinnerProps = {
  readonly size?: number;
  readonly color?: ThemeColor;
  readonly testID?: string;
};

export function Spinner({ size = 24, color = 'selected', testID }: SpinnerProps): ReactElement {
  const turn = useSharedValue(0);

  useEffect(() => {
    turn.set(withRepeat(withTiming(360, { duration: TURN_MS, easing: Easing.linear }), -1));
    return () => cancelAnimation(turn);
  }, [turn]);

  const turning = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }] }));

  return (
    <Animated.View
      testID={testID}
      accessibilityRole="progressbar"
      style={[{ width: size, height: size }, turning]}
    >
      <Glyph name="spinner" size={size} color={color} />
    </Animated.View>
  );
}
