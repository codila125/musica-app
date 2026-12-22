import { type ReactElement, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Glyph } from '@/shared/components/Glyph';
import { TAP_SIZE } from '@/shared/components/IconButton';
import { useTheme } from '@/shared/hooks/use-theme';
import { arrive, OVERSHOOT, REDUCED_FADE_MS } from '@/shared/motion/motion';
import { PressScale } from '@/shared/motion/PressScale';

const EMPTY_MS = 240;
const BURST_MS = 520;
const RAY_COUNT = 10;
const RAY_ANGLES = Array.from({ length: RAY_COUNT }, (_, index) => (index * 360) / RAY_COUNT);
const RAY_LENGTH = 5;

type LikeButtonProps = {
  readonly isLiked: boolean;
  readonly size: number;
  readonly onPress: () => void;
};

/** The heart fills with a soft overshoot and sends out ten short rays. */
export function LikeButton({ isLiked, size, onPress }: LikeButtonProps): ReactElement {
  const isMotionReduced = useReducedMotion();
  const filled = useSharedValue(isLiked ? 1 : 0);
  const burst = useSharedValue(1);

  useEffect(() => {
    if (isMotionReduced) filled.set(withTiming(isLiked ? 1 : 0, { duration: REDUCED_FADE_MS }));
    else if (isLiked) filled.set(withSpring(1, OVERSHOOT));
    else filled.set(withTiming(0, arrive(EMPTY_MS)));
  }, [filled, isLiked, isMotionReduced]);

  const handlePress = (): void => {
    if (!isLiked && !isMotionReduced) {
      burst.set(0);
      burst.set(withTiming(1, arrive(BURST_MS)));
    }
    onPress();
  };

  const heart = useAnimatedStyle(() => ({
    opacity: Math.min(1, filled.get() * 2),
    transform: [{ scale: isMotionReduced ? 1 : filled.get() }],
  }));

  return (
    <PressScale
      testID="like-button"
      accessibilityLabel={isLiked ? 'Unlike track' : 'Like track'}
      accessibilityState={{ checked: isLiked }}
      onPress={handlePress}
      style={styles.button}
    >
      <Rays burst={burst} distance={size * 0.66} />
      <Glyph name="favorite" size={size} color="textSecondary" />
      <Animated.View style={[styles.filled, heart]}>
        <Glyph name="favorite-filled" size={size} />
      </Animated.View>
    </PressScale>
  );
}

type RaysProps = {
  readonly burst: SharedValue<number>;
  /** From the middle of the heart to where a ray starts. */
  readonly distance: number;
};

function Rays({ burst, distance }: RaysProps): ReactElement {
  const theme = useTheme();
  const bursting = useAnimatedStyle(() => ({
    opacity: 1 - burst.get(),
    transform: [{ scale: 0.7 + 0.5 * burst.get() }],
  }));
  return (
    <Animated.View pointerEvents="none" style={[styles.rays, bursting]}>
      {RAY_ANGLES.map((angle) => (
        <View
          key={angle}
          style={[
            styles.ray,
            {
              backgroundColor: theme.liked,
              transform: [{ rotate: `${angle}deg` }, { translateY: -distance }],
            },
          ]}
        />
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  button: {
    width: TAP_SIZE,
    height: TAP_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filled: {
    position: 'absolute',
  },
  rays: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ray: {
    position: 'absolute',
    width: 2.5,
    height: RAY_LENGTH,
    borderRadius: 1.25,
  },
});
