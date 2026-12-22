import type { Animated } from 'react-native';

import { LAUNCH_MS } from './launch-timeline';

/** Between these the driver draws straight lines, too short to see. */
const SAMPLE_MS = 20;
const SAMPLES: readonly number[] = Array.from(
  { length: LAUNCH_MS / SAMPLE_MS + 1 },
  (_, index) => index * SAMPLE_MS,
);

/**
 * Follows the timeline on React Native's own driver. Reanimated lays out the whole app for every
 * frame, which is what made the launch stutter once the first page was there.
 */
export function alongTimeline(
  clock: Animated.Value,
  valueAt: (ms: number) => number,
): Animated.AnimatedInterpolation<number> {
  return clock.interpolate({ inputRange: [...SAMPLES], outputRange: SAMPLES.map(valueAt) });
}

/** The same for an angle, in degrees. */
export function turnAlongTimeline(
  clock: Animated.Value,
  degreesAt: (ms: number) => number,
): Animated.AnimatedInterpolation<string> {
  // Written out in full, as the driver cannot read tiny numbers such as 1e-7.
  const outputRange = SAMPLES.map((ms) => `${degreesAt(ms).toFixed(3)}deg`);
  return clock.interpolate({ inputRange: [...SAMPLES], outputRange });
}
