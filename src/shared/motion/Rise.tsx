import { type ReactElement, type ReactNode, useEffect } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { arrive, REDUCED_FADE_MS } from './motion';

type RiseProps = {
  readonly children: ReactNode;
  /** Wait before arriving, so items in a group follow each other. */
  readonly delay?: number;
  readonly duration?: number;
  readonly distance?: number;
  readonly style?: StyleProp<ViewStyle>;
};

/** Fades its content in while lifting it into place, once, when it first appears. */
export function Rise({
  children,
  delay = 0,
  duration = 420,
  distance = 14,
  style,
}: RiseProps): ReactElement {
  const isMotionReduced = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.set(
      isMotionReduced
        ? withTiming(1, { duration: REDUCED_FADE_MS })
        : withDelay(delay, withTiming(1, arrive(duration))),
    );
  }, [delay, duration, isMotionReduced, progress]);

  const arriving = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ translateY: isMotionReduced ? 0 : (1 - progress.get()) * distance }],
  }));

  return <Animated.View style={[style, arriving]}>{children}</Animated.View>;
}
