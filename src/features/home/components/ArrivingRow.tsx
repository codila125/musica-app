import type { ReactElement, ReactNode } from 'react';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
} from 'react-native-reanimated';

import { arrivalShare } from '@/shared/motion/arrival';
import { REDUCED_FADE_MS } from '@/shared/motion/motion';

const FIRST_ROW_MS = 200;
const ROW_STAGGER_MS = 60;
const FADE_MS = 360;
const LIFT_MS = 460;
const LIFT_DISTANCE = 20;

type ArrivingRowProps = {
  readonly index: number;
  /** Milliseconds since the list began to arrive. */
  readonly arrival: SharedValue<number>;
  readonly children: ReactNode;
};

/**
 * Lifts a row into place a little after the one above it. Every row reads one
 * clock, so a row scrolled away and back is simply there.
 */
export function ArrivingRow({ index, arrival, children }: ArrivingRowProps): ReactElement {
  const isMotionReduced = useReducedMotion();
  const start = FIRST_ROW_MS + index * ROW_STAGGER_MS;
  const arriving = useAnimatedStyle(() => {
    if (isMotionReduced) return { opacity: Math.min(1, arrival.get() / REDUCED_FADE_MS) };
    const lift = arrivalShare(arrival.get(), { start, duration: LIFT_MS });
    return {
      opacity: arrivalShare(arrival.get(), { start, duration: FADE_MS }),
      transform: [{ translateY: (1 - lift) * LIFT_DISTANCE }],
    };
  });
  return <Animated.View style={arriving}>{children}</Animated.View>;
}
