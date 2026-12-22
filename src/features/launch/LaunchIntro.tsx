import { type ReactElement, useEffect, useState } from 'react';
import {
  Animated,
  Appearance,
  Easing,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { hideNativeSplash, holdNativeSplash } from '@/lib/splash-screen';
import { Picture } from '@/shared/components/Picture';
import { RecordHorizon } from '@/shared/components/RecordHorizon';
import { Surface } from '@/shared/components/Surface';
import { ThemedText } from '@/shared/components/ThemedText';
import { firstPageShown } from '@/shared/first-page-shown';
import { useDock } from '@/shared/layout/dock';
import { useWindowLayout } from '@/shared/layout/use-window-layout';
import { useMaterials } from '@/shared/materials/use-materials';
import { REDUCED_FADE_MS } from '@/shared/motion/motion';
import { type ColorScheme, resolvePalette } from '@/shared/palettes';

import { whenFramesAreEven } from './even-frames';
import { alongTimeline, turnAlongTimeline } from './launch-motion';
import {
  ENTERED_MS,
  LAUNCH_MS,
  type LaunchFrame,
  launchFrameAt,
  letterFrameAt,
  restingRimHeight,
} from './launch-timeline';
import { SPLASH_MARK_SIZE } from './splash-mark';
import { TurningRecord } from './TurningRecord';
import type { LaunchStage } from './use-launch-stage';

holdNativeSplash();
// Read before the saved palette is applied, as that changes what the phone's mode reads as.
const SPLASH_PALETTE = resolvePalette('system', Appearance.getColorScheme());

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
/** The mark, the cloth, the sun, and the record twice. */
const PICTURE_COUNT = 5;
/** A server can be slow, or there may be nothing to play yet. */
const LONGEST_HOLD_MS = 1500;

type RunOptions = { readonly fromMs: number; readonly toMs: number; readonly onEnd: () => void };

/** Moves the clock at its own pace, and says when it has arrived. */
function runClock(clock: Animated.Value, { fromMs, toMs, onEnd }: RunOptions): void {
  Animated.timing(clock, {
    toValue: toMs,
    duration: toMs - fromMs,
    easing: Easing.linear,
    useNativeDriver: true,
  }).start(({ finished }) => {
    if (finished) onEnd();
  });
}

type LaunchIntroProps = {
  readonly stage: LaunchStage;
  /** Everything is in place and still: the time to load the app behind it. */
  readonly onEntered: () => void;
  readonly onFinish: () => void;
};

/** Plays once per cold start, over the app. */
export function LaunchIntro({ stage, onEntered, onFinish }: LaunchIntroProps): ReactElement | null {
  const isPlayed = stage === 'played';
  useEffect(() => {
    if (isPlayed) hideNativeSplash({ fadeMs: REDUCED_FADE_MS });
  }, [isPlayed]);

  return isPlayed ? null : (
    <LaunchAnimation stage={stage} onEntered={onEntered} onFinish={onFinish} />
  );
}

function LaunchAnimation({ stage, onEntered, onFinish }: LaunchIntroProps): ReactElement {
  const window = useWindowDimensions();
  const dock = useDock();
  const isPhone = useWindowLayout().windowClass === 'phone';
  const [loadedCount, setLoadedCount] = useState(0);
  const [isWaitOver, setIsWaitOver] = useState(false);
  const [clock] = useState(() => new Animated.Value(0));
  const [presence] = useState(() => new Animated.Value(1));
  const isPlaying = isWaitOver || loadedCount >= PICTURE_COUNT;

  const rimHeight = restingRimHeight(window);
  const drop = isPhone ? rimHeight - dock.nav : rimHeight;
  const along = (part: keyof LaunchFrame): Animated.AnimatedInterpolation<number> =>
    alongTimeline(clock, (ms) => launchFrameAt(ms, { rimHeight, drop })[part]);
  const turn = turnAlongTimeline(clock, (ms) => launchFrameAt(ms, { rimHeight, drop }).recordTurn);

  const handleLoad = (): void => setLoadedCount((count) => count + 1);
  const handleSkip = (): void => {
    setIsWaitOver(true);
    onEntered();
    Animated.timing(presence, {
      toValue: 0,
      duration: SKIP_FADE_MS,
      useNativeDriver: true,
    }).start(onFinish);
  };

  useEffect(() => {
    const longestWait = setTimeout(() => setIsWaitOver(true), LONGEST_WAIT_MS);
    return () => clearTimeout(longestWait);
  }, []);

  useEffect(() => {
    if (!isPlaying) return;
    hideNativeSplash({ fadeMs: 0 });
    runClock(clock, { fromMs: 0, toMs: ENTERED_MS, onEnd: onEntered });
  }, [clock, isPlaying, onEntered]);

  useEffect(() => {
    if (stage !== 'holding') return;
    const leave = (): void =>
      runClock(clock, { fromMs: ENTERED_MS, toMs: LAUNCH_MS, onEnd: onFinish });
    let stopWatching = (): void => {};
    const longestHold = setTimeout(() => {
      stopWaiting();
      leave();
    }, LONGEST_HOLD_MS);
    // The first songs and their covers are still being drawn when the page says it is there.
    const stopListening = firstPageShown.listen(() => {
      stopWatching = whenFramesAreEven(() => {
        stopWaiting();
        leave();
      });
    });
    function stopWaiting(): void {
      stopListening();
      stopWatching();
      clearTimeout(longestHold);
    }
    return stopWaiting;
  }, [clock, onFinish, stage]);

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: presence }]}>
      <Pressable
        testID="launch-intro"
        aria-hidden
        importantForAccessibility="no-hide-descendants"
        onPress={handleSkip}
        style={StyleSheet.absoluteFill}
      >
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: SPLASH_PALETTE.logo.tile, opacity: along('tileOpacity') },
          ]}
        />
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: along('clothOpacity') }]}>
          <Surface material="cloth" onPictureLoadEnd={handleLoad} style={StyleSheet.absoluteFill} />
        </Animated.View>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            styles.centred,
            { opacity: along('markOpacity'), transform: [{ translateY: along('markShift') }] },
          ]}
        >
          <Picture
            source={SPLASH_MARKS[SPLASH_PALETTE.scheme]}
            onLoadEnd={handleLoad}
            style={styles.mark}
          />
        </Animated.View>
        <Animated.View
          style={[
            styles.sun,
            {
              bottom: rimHeight - SUN_SIZE,
              opacity: along('sunOpacity'),
              transform: [{ translateY: along('sunShift') }, { scale: along('sunScale') }],
            },
          ]}
        >
          <Surface material="sun" onPictureLoadEnd={handleLoad} style={styles.sunDisc} />
        </Animated.View>
        <Animated.View
          style={[
            styles.record,
            {
              height: rimHeight,
              opacity: along('recordOpacity'),
              transform: [{ translateY: along('recordShift') }],
            },
          ]}
        >
          <RecordHorizon width={window.width} top={0} height={rimHeight}>
            <TurningRecord width={window.width} turn={turn} onLoadEnd={handleLoad} />
          </RecordHorizon>
        </Animated.View>
        <Animated.View
          style={[
            styles.word,
            { opacity: along('wordOpacity'), transform: [{ translateY: along('wordShift') }] },
          ]}
        >
          <LaunchWord clock={clock} />
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

type ClockProps = { readonly clock: Animated.Value };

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
  const arriving = {
    opacity: alongTimeline(clock, (ms) => letterFrameAt(ms, index).opacity),
    transform: [{ translateY: alongTimeline(clock, (ms) => letterFrameAt(ms, index).shift) }],
  };
  return (
    <Animated.View style={[styles.letter, arriving]}>
      <ThemedText type="headline" allowFontScaling={false} style={styles.letterText}>
        {letter}
      </ThemedText>
    </Animated.View>
  );
}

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
