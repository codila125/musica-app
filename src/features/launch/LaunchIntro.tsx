import { type ReactElement, useEffect, useState } from 'react';
import { Appearance, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  type DerivedValue,
  Easing,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { hideNativeSplash, holdNativeSplash } from '@/lib/splash-screen';
import { Picture } from '@/shared/components/Picture';
import { RecordHorizon } from '@/shared/components/RecordHorizon';
import { Surface } from '@/shared/components/Surface';
import { ThemedText } from '@/shared/components/ThemedText';
import { useDock } from '@/shared/layout/dock';
import { useWindowLayout } from '@/shared/layout/use-window-layout';
import { useMaterials } from '@/shared/materials/use-materials';
import { REDUCED_FADE_MS } from '@/shared/motion/motion';
import { type ColorScheme, resolvePalette } from '@/shared/palettes';

import { getLaunchIntroStatus, setLaunchIntroStatus } from './launch-intro.store';
import { LAUNCH_MS, launchFrameAt, letterFrameAt, restingRimHeight } from './launch-timeline';
import { SPLASH_MARK_SIZE } from './splash-mark';
import { TurningRecord } from './TurningRecord';

holdNativeSplash();

/** The pictures the native splash shows; it follows the phone, not the theme chosen in the app. */
const SPLASH_MARKS: Readonly<Record<ColorScheme, number>> = {
  light: require('@/assets/images/icons/sunset/splash-icon.png'),
  dark: require('@/assets/images/icons/night/splash-icon.png'),
};
const WORD = [...'musica'];
const WORD_TOP = '33.7%';
const SUN_SIZE = 256;
const SKIP_FADE_MS = 180;
/** The splash must never outstay a picture that fails to load. */
const LONGEST_WAIT_MS = 700;

/** Plays once per cold start over the app, which loads underneath. */
export function LaunchIntro(): ReactElement | null {
  const isMotionReduced = useReducedMotion();
  const [isShown, setIsShown] = useState(
    () => !isMotionReduced && getLaunchIntroStatus() === 'pending',
  );

  useEffect(() => {
    if (isShown) return;
    setLaunchIntroStatus('played');
    hideNativeSplash({ fadeMs: REDUCED_FADE_MS });
  }, [isShown]);

  return isShown ? <LaunchAnimation onFinish={() => setIsShown(false)} /> : null;
}

function LaunchAnimation({ onFinish }: { readonly onFinish: () => void }): ReactElement {
  const window = useWindowDimensions();
  const dock = useDock();
  const isPhone = useWindowLayout().windowClass === 'phone';
  const [splash] = useState(() => resolvePalette('system', Appearance.getColorScheme()));
  const [isPlaying, setIsPlaying] = useState(false);
  const clock = useSharedValue(0);
  const presence = useSharedValue(1);

  const rimHeight = restingRimHeight(window);
  const drop = isPhone ? rimHeight - dock.nav : rimHeight;
  const frame = useDerivedValue(() => launchFrameAt(clock.get(), { rimHeight, drop }));

  const handleReady = (): void => setIsPlaying(true);
  const handleSkip = (): void => {
    setIsPlaying(true);
    presence.set(
      withTiming(0, { duration: SKIP_FADE_MS }, (isDone) => {
        if (isDone) scheduleOnRN(onFinish);
      }),
    );
  };

  useEffect(() => {
    const longestWait = setTimeout(() => setIsPlaying(true), LONGEST_WAIT_MS);
    return () => clearTimeout(longestWait);
  }, []);

  useEffect(() => {
    if (!isPlaying) return;
    hideNativeSplash({ fadeMs: 0 });
    clock.set(
      withTiming(LAUNCH_MS, { duration: LAUNCH_MS, easing: Easing.linear }, (isDone) => {
        if (isDone) scheduleOnRN(onFinish);
      }),
    );
  }, [clock, isPlaying, onFinish]);

  const overlay = useAnimatedStyle(() => ({ opacity: presence.get() }));
  const tile = useAnimatedStyle(() => ({ opacity: clock.get() < COVERED_MS ? 1 : 0 }));
  const cloth = useAnimatedStyle(() => ({ opacity: frame.get().clothOpacity }));
  const mark = useAnimatedStyle(() => ({
    opacity: frame.get().markOpacity,
    transform: [{ translateY: frame.get().markShift }],
  }));
  const sun = useAnimatedStyle(() => ({
    opacity: frame.get().sunOpacity,
    transform: [{ translateY: frame.get().sunShift }, { scale: frame.get().sunScale }],
  }));
  const record = useAnimatedStyle(() => ({
    opacity: frame.get().recordOpacity,
    transform: [{ translateY: frame.get().recordShift }],
  }));
  const turn = useDerivedValue(() => frame.get().recordTurn);
  const word = useAnimatedStyle(() => ({
    opacity: frame.get().wordOpacity,
    transform: [{ translateY: frame.get().wordShift }],
  }));

  return (
    <Animated.View style={[StyleSheet.absoluteFill, overlay]}>
      <Pressable
        testID="launch-intro"
        aria-hidden
        importantForAccessibility="no-hide-descendants"
        onPress={handleSkip}
        style={StyleSheet.absoluteFill}
      >
        <Animated.View
          style={[StyleSheet.absoluteFill, { backgroundColor: splash.logo.tile }, tile]}
        />
        <Animated.View style={[StyleSheet.absoluteFill, cloth]}>
          <Surface material="cloth" style={StyleSheet.absoluteFill} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, styles.centred, mark]}>
          <Picture
            source={SPLASH_MARKS[splash.scheme]}
            onLoadEnd={handleReady}
            style={styles.mark}
          />
        </Animated.View>
        <Animated.View style={[styles.sun, { bottom: rimHeight - SUN_SIZE }, sun]}>
          <Surface material="sun" style={styles.sunDisc} />
        </Animated.View>
        <Animated.View style={[styles.record, { height: rimHeight }, record]}>
          <RecordHorizon width={window.width} top={0} height={rimHeight}>
            <TurningRecord width={window.width} turn={turn} />
          </RecordHorizon>
        </Animated.View>
        <Animated.View style={[styles.word, word]}>
          <LaunchWord clock={clock} />
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

type ClockProps = { readonly clock: DerivedValue<number> };

/** Grained like every page title, with flecks in the page's own colour. */
function LaunchWord({ clock }: ClockProps): ReactElement {
  const materials = useMaterials();
  return (
    <View style={styles.letters}>
      {WORD.map((letter, index) => (
        <LaunchLetter key={letter} letter={letter} index={index} clock={clock} />
      ))}
      <Picture source={materials.fleck} contentFit="cover" style={StyleSheet.absoluteFill} />
    </View>
  );
}

type LaunchLetterProps = ClockProps & { readonly letter: string; readonly index: number };

function LaunchLetter({ letter, index, clock }: LaunchLetterProps): ReactElement {
  const arriving = useAnimatedStyle(() => {
    const { opacity, shift } = letterFrameAt(clock.get(), index);
    return { opacity, transform: [{ translateY: shift }] };
  });
  return (
    <Animated.View style={[styles.letter, arriving]}>
      <ThemedText type="headline" allowFontScaling={false} style={styles.letterText}>
        {letter}
      </ThemedText>
    </Animated.View>
  );
}

/** By now the cloth covers the splash colour, which must not show again as the cloth fades. */
const COVERED_MS = 2400;

const styles = StyleSheet.create({
  centred: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  mark: {
    width: SPLASH_MARK_SIZE,
    height: SPLASH_MARK_SIZE,
  },
  sun: {
    position: 'absolute',
    alignSelf: 'center',
  },
  sunDisc: {
    width: SUN_SIZE,
    height: SUN_SIZE,
    borderRadius: SUN_SIZE / 2,
  },
  record: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  word: {
    position: 'absolute',
    top: WORD_TOP,
    alignSelf: 'center',
  },
  letters: {
    flexDirection: 'row',
  },
  /** The gaps are tightened here because one letter alone has no spacing to tighten. */
  letter: {
    marginHorizontal: -1.3,
  },
  letterText: {
    fontSize: 52,
    lineHeight: 62,
    letterSpacing: 0,
  },
});
