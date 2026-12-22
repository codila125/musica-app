import { useEffect, useState } from 'react';
import {
  BackHandler,
  type GestureResponderHandlers,
  PanResponder,
  useWindowDimensions,
} from 'react-native';
import {
  type SharedValue,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { REDUCED_FADE_MS, travel } from '@/shared/motion/motion';

import { useLatest } from './use-latest';

const OPEN_MS = 640;
const CLOSE_MS = 560;
/** Letting go further down than this closes the player. */
const DISMISS_DISTANCE = 90;
/** A flick closes it sooner, once it is clearly more than a tap. */
const FLICK_DISTANCE = 30;
const FLICK_SPEED = 0.8;
const SWIPE_START = 8;
/** How much of the window a swipe covers before the player has gone completely. */
const SWIPE_SHARE = 0.7;

type Phase = 'closed' | 'opening' | 'open' | 'held' | 'closing';

type PlayerOpening = {
  /** 0 while the player is small, 1 while it fills the screen. */
  readonly openness: SharedValue<number>;
  readonly isFullShown: boolean;
  /** The mini player or side panel; gone once the full player covers it. */
  readonly isSmallShown: boolean;
  readonly open: () => void;
  readonly close: () => void;
  /** Spread on whatever can be swiped down to close the player. */
  readonly swipeHandlers: GestureResponderHandlers;
};

/** Opens and closes the full player: by button, by Android's back, or by swiping it down. */
export function usePlayerOpening(): PlayerOpening {
  const isMotionReduced = useReducedMotion();
  const { height } = useWindowDimensions();
  const openness = useSharedValue(0);
  const [phase, setPhase] = useState<Phase>('closed');
  const isFullShown = phase !== 'closed';
  const swipeLength = useLatest(height * SWIPE_SHARE);

  useEffect(() => {
    if (phase !== 'opening' && phase !== 'closing') return;
    const isOpening = phase === 'opening';
    const duration = isOpening ? OPEN_MS : CLOSE_MS;
    openness.set(
      withTiming(
        isOpening ? 1 : 0,
        travel(isMotionReduced ? REDUCED_FADE_MS : duration),
        (isFinished) => {
          'worklet';
          if (isFinished) scheduleOnRN(setPhase, isOpening ? 'open' : 'closed');
        },
      ),
    );
  }, [isMotionReduced, openness, phase]);

  useEffect(() => {
    if (!isFullShown) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setPhase('closing');
      return true;
    });
    return () => subscription.remove();
  }, [isFullShown]);

  const [swipe] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_event, { dx, dy }) =>
        dy > SWIPE_START && dy > Math.abs(dx) * 1.5,
      onPanResponderGrant: () => setPhase('held'),
      onPanResponderMove: (_event, { dy }) =>
        openness.set(1 - Math.min(1, Math.max(0, dy / swipeLength.current))),
      onPanResponderRelease: (_event, { dy, vy }) => {
        const isFlicked = dy > FLICK_DISTANCE && vy > FLICK_SPEED;
        setPhase(isFlicked || dy > DISMISS_DISTANCE ? 'closing' : 'opening');
      },
      onPanResponderTerminate: () => setPhase('opening'),
    }),
  );

  return {
    openness,
    isFullShown,
    isSmallShown: phase !== 'open',
    open: () => setPhase('opening'),
    close: () => setPhase('closing'),
    swipeHandlers: swipe.panHandlers,
  };
}
