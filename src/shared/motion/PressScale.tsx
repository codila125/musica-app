import type { ReactElement } from 'react';
import {
  type GestureResponderEvent,
  Pressable,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { arrive } from './motion';

const PRESSED_SCALE = 0.94;
const PRESSED_OPACITY = 0.7;
const DISABLED_OPACITY = 0.5;
const PRESS_IN_MS = 90;
const PRESS_OUT_MS = 170;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type PressScaleProps = Omit<PressableProps, 'style'> & {
  readonly style?: StyleProp<ViewStyle>;
};

/** A pressable that gives a little under the finger. Every tappable thing uses it. */
export function PressScale({
  style,
  disabled,
  onPressIn,
  onPressOut,
  ...rest
}: PressScaleProps): ReactElement {
  const isMotionReduced = useReducedMotion();
  const pressure = useSharedValue(0);

  const handlePressIn = (event: GestureResponderEvent): void => {
    pressure.set(withTiming(1, arrive(PRESS_IN_MS)));
    onPressIn?.(event);
  };
  const handlePressOut = (event: GestureResponderEvent): void => {
    pressure.set(withTiming(0, arrive(PRESS_OUT_MS)));
    onPressOut?.(event);
  };
  const pressed = useAnimatedStyle(() => ({
    opacity: isMotionReduced ? 1 - pressure.get() * (1 - PRESSED_OPACITY) : 1,
    transform: [{ scale: isMotionReduced ? 1 : 1 - pressure.get() * (1 - PRESSED_SCALE) }],
  }));

  return (
    <AnimatedPressable
      accessibilityRole="button"
      disabled={disabled}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[style, disabled ? { opacity: DISABLED_OPACITY } : pressed]}
      {...rest}
    />
  );
}
