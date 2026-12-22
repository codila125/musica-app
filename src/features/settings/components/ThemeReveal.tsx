import { type ReactElement, useEffect, useSyncExternalStore } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import {
  finishThemeReveal,
  getThemeReveal,
  subscribeToThemeReveal,
  type ThemeReveal as ThemeRevealRequest,
} from '@/features/settings/theme-reveal.store';
import { releasePictures } from '@/lib/picture-memory';
import { Picture } from '@/shared/components/Picture';
import { MATERIALS } from '@/shared/materials/materials';
import { arrive, REDUCED_FADE_MS, travel } from '@/shared/motion/motion';
import { PALETTES } from '@/shared/palettes';

const SPREAD_MS = 900;
const UNCOVER_MS = 320;
/** Lets the pictures of the new theme load before the app shows again. */
const SETTLE_MS = 160;
/** The circle starts as a dot: the page inside it is scaled by the inverse, which has no value at 0. */
const START_SCALE = 0.01;

/** Covers the app while the theme changes. One per app, above everything else in the shell. */
export function ThemeReveal(): ReactElement | null {
  const reveal = useSyncExternalStore(subscribeToThemeReveal, getThemeReveal, getThemeReveal);
  return reveal ? <SpreadingTheme reveal={reveal} /> : null;
}

function SpreadingTheme({ reveal }: { readonly reveal: ThemeRevealRequest }): ReactElement {
  const { width, height } = useWindowDimensions();
  const isMotionReduced = useReducedMotion();
  const cover = useSharedValue(0);
  const veil = useSharedValue(1);
  const { paletteName, origin, apply } = reveal;
  const radius = Math.hypot(
    Math.max(origin.x, width - origin.x),
    Math.max(origin.y, height - origin.y),
  );

  useEffect(() => {
    const uncover = (): void => {
      const fade = isMotionReduced ? { duration: REDUCED_FADE_MS } : arrive(UNCOVER_MS);
      veil.set(
        withDelay(
          SETTLE_MS,
          withTiming(0, fade, () => {
            'worklet';
            scheduleOnRN(finishThemeReveal);
          }),
        ),
      );
    };
    const switchTheme = (): void => {
      void apply().then(uncover);
    };
    cover.set(
      withTiming(1, travel(isMotionReduced ? REDUCED_FADE_MS : SPREAD_MS), (isFinished) => {
        'worklet';
        if (isFinished) scheduleOnRN(switchTheme);
      }),
    );
  }, [apply, cover, isMotionReduced, veil]);

  useEffect(() => releasePictures, []);

  const spreading = useAnimatedStyle(() => ({
    opacity: isMotionReduced ? cover.get() * veil.get() : veil.get(),
    transform: [{ scale: isMotionReduced ? 1 : START_SCALE + (1 - START_SCALE) * cover.get() }],
  }));
  /** Undoes the circle's scale, so the new page stands still while it is uncovered. */
  const still = useAnimatedStyle(() => ({
    transform: [
      { scale: isMotionReduced ? 1 : 1 / (START_SCALE + (1 - START_SCALE) * cover.get()) },
    ],
  }));

  return (
    <View
      testID="theme-reveal"
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      style={styles.window}
    >
      <Animated.View
        style={[
          styles.circle,
          {
            left: origin.x - radius,
            top: origin.y - radius,
            width: radius * 2,
            height: radius * 2,
            borderRadius: radius,
            backgroundColor: PALETTES[paletteName].colors.background,
          },
          spreading,
        ]}
      >
        <Animated.View
          style={[
            styles.page,
            {
              left: radius - origin.x,
              top: radius - origin.y,
              width,
              height,
              transformOrigin: [origin.x, origin.y, 0],
            },
            still,
          ]}
        >
          <Picture
            source={MATERIALS[paletteName].cloth}
            contentFit="cover"
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  window: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
  },
  circle: {
    position: 'absolute',
    overflow: 'hidden',
  },
  page: {
    position: 'absolute',
  },
});
