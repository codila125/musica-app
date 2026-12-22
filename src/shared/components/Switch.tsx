import { type ReactElement, useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { OVERSHOOT } from '@/shared/motion/motion';
import { PressScale } from '@/shared/motion/PressScale';

import { Surface } from './Surface';

type SwitchProps = {
  readonly value: boolean;
  readonly onValueChange: (value: boolean) => void;
  /** Said by screen readers; the visible words sit beside the switch. */
  readonly label: string;
  readonly isDisabled?: boolean;
};

const TRAVEL_DISTANCE = 20;

export function Switch({
  value,
  onValueChange,
  label,
  isDisabled = false,
}: SwitchProps): ReactElement {
  const position = useSharedValue(value ? 1 : 0);

  useEffect(() => {
    position.set(withSpring(value ? 1 : 0, OVERSHOOT));
  }, [position, value]);

  const sliding = useAnimatedStyle(() => ({
    transform: [{ translateX: position.get() * TRAVEL_DISTANCE }],
  }));

  return (
    <PressScale
      accessibilityRole="switch"
      accessibilityLabel={label}
      aria-checked={value}
      disabled={isDisabled}
      hitSlop={HIT_SLOP}
      onPress={() => onValueChange(!value)}
    >
      <Surface material={value ? 'sun' : 'raised'} style={styles.track}>
        <Animated.View style={sliding}>
          <Surface material={value ? 'disc' : 'muted'} style={styles.knob} />
        </Animated.View>
      </Surface>
    </PressScale>
  );
}

const HIT_SLOP = 8;

const styles = StyleSheet.create({
  track: {
    width: 48,
    height: 28,
    borderRadius: 14,
    padding: 4,
  },
  knob: {
    width: 20,
    height: 20,
    borderRadius: 10,
  },
});
