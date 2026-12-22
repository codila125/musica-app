import { Easing, type WithSpringConfig, type WithTimingConfig } from 'react-native-reanimated';

/** For things arriving: quick at first, very slow at the end. */
const ARRIVE = Easing.bezier(0.16, 1, 0.3, 1);
/** For things travelling between two places. */
const TRAVEL = Easing.bezier(0.65, 0, 0.35, 1);

export const REDUCED_FADE_MS = 150;

/** Kept for the sun, icons, hearts and switches. */
export const OVERSHOOT: WithSpringConfig = { damping: 13, stiffness: 170, mass: 0.9 };

export function arrive(duration: number): WithTimingConfig {
  return { duration, easing: ARRIVE };
}

export function travel(duration: number): WithTimingConfig {
  return { duration, easing: TRAVEL };
}
