import {
  type Context,
  createContext,
  type ReactElement,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from 'react';
import { Animated } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

/** Three frames at 60 Hz: every redraw repaints much of the screen, and slow movement needs few. */
const STEP_MS = 50;
/** The driver is handed every step of a stretch at once, so a long loop is given in pieces. */
const LONGEST_STRETCH_MS = 20_000;

/** Whether decorations here can be seen; those that cannot must not cost any battery. */
const AmbientMotionContext: Context<boolean> = createContext(true);

type AmbientMotionScopeProps = { readonly isSeen: boolean; readonly children: ReactNode };

/** Stills the decorations inside while it is not seen, or while a scope around it is not. */
export function AmbientMotionScope({ isSeen, children }: AmbientMotionScopeProps): ReactElement {
  const isAroundSeen = useIsAmbientMotionSeen();
  return <AmbientMotionContext value={isAroundSeen && isSeen}>{children}</AmbientMotionContext>;
}

export function useIsAmbientMotionSeen(): boolean {
  return useContext(AmbientMotionContext);
}

/** Steady movement in steps, for decorations that need not be redrawn on every frame. */
export function inSteps(durationMs: number): (share: number) => number {
  const count = Math.max(1, Math.round(durationMs / STEP_MS));
  return (share) => Math.floor(share * count) / count;
}

/**
 * Goes from 0 to 1 again and again while running and seen, and stays where it is otherwise.
 *
 * These use React Native's own driver rather than Reanimated: Reanimated lays the whole page out
 * for every step, which decorations that never stop cannot afford. Nothing that can be pressed may
 * move this way, as presses would not follow it.
 */
export function useAmbientLoop(isRunning: boolean, durationMs: number): Animated.Value {
  const isSeen = useIsAmbientMotionSeen();
  const isMotionReduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(0));
  const isMoving = isRunning && isSeen && !isMotionReduced;

  useEffect(() => {
    if (!isMoving) return;
    let isStopped = false;
    const moveOn = (from: number): void => {
      if (isStopped) return;
      const stretchMs = Math.min((1 - from) * durationMs, LONGEST_STRETCH_MS);
      const next = from + stretchMs / durationMs;
      Animated.timing(progress, {
        toValue: next,
        duration: stretchMs,
        easing: inSteps(stretchMs),
        isInteraction: false,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished || isStopped) return;
        if (next < 1) {
          moveOn(next);
          return;
        }
        progress.setValue(0);
        moveOn(0);
      });
    };
    progress.stopAnimation(moveOn);
    return () => {
      isStopped = true;
      progress.stopAnimation();
    };
  }, [durationMs, isMoving, progress]);

  return progress;
}
