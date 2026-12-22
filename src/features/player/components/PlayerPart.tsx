import { type ReactElement, type ReactNode, useEffect } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { arrive, REDUCED_FADE_MS } from '@/shared/motion/motion';

const FIRST_DELAY_MS = 280;
const STAGGER_MS = 70;
const ARRIVE_MS = 420;
const RISE = 18;
/** Parts are gone by the time the closing player is this far open. */
const LEFT_AT = 0.55;

type PlayerPartProps = {
  readonly openness: SharedValue<number>;
  /** Its place in the opening; each part arrives just after the one before. */
  readonly order: number;
  readonly children: ReactNode;
  readonly style?: StyleProp<ViewStyle>;
};

/** One group of the full player. Follows the record up, and leaves first when it closes. */
export function PlayerPart({ openness, order, children, style }: PlayerPartProps): ReactElement {
  const isMotionReduced = useReducedMotion();
  const arrival = useSharedValue(0);

  useEffect(() => {
    arrival.set(
      isMotionReduced
        ? withTiming(1, { duration: REDUCED_FADE_MS })
        : withDelay(FIRST_DELAY_MS + order * STAGGER_MS, withTiming(1, arrive(ARRIVE_MS))),
    );
  }, [arrival, isMotionReduced, order]);

  const arriving = useAnimatedStyle(() => ({
    opacity: arrival.get() * Math.max(0, (openness.get() - LEFT_AT) / (1 - LEFT_AT)),
    transform: [{ translateY: isMotionReduced ? 0 : (1 - arrival.get()) * RISE }],
  }));

  return (
    <Animated.View pointerEvents="box-none" style={[style, arriving]}>
      {children}
    </Animated.View>
  );
}
