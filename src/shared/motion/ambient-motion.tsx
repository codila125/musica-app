import {
  type Context,
  createContext,
  type ReactElement,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Animated, Platform } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { useIsAppHidden } from '@/shared/hooks/use-while-visible';

/** Every redraw repaints much of the screen, and slow movement needs few. */
const STEP_MS = 100;

/** Moves views without rendering. The web has no such driver, and refuses to pretend. */
const NATIVE_VALUE = { useNativeDriver: Platform.OS !== 'web' } as const;

const movers = new Set<() => void>();
let clock: ReturnType<typeof setInterval> | null = null;

/** Moves all decorations at the same moments, so together they cost one redraw a step. */
function onEachStep(move: () => void): () => void {
  movers.add(move);
  clock ??= setInterval(() => {
    for (const moveOn of movers) moveOn();
  }, STEP_MS);
  return () => {
    movers.delete(move);
    if (movers.size > 0 || clock === null) return;
    clearInterval(clock);
    clock = null;
  };
}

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

/**
 * Goes from 0 to 1 again and again while running and seen, and stays where it is otherwise.
 *
 * These use React Native's own driver rather than Reanimated: Reanimated lays the whole page out
 * for every step, which decorations that never stop cannot afford. The steps are set one by one, as
 * Android redraws on every frame of a native animation, even while its value stays the same. Nothing
 * that can be pressed may move this way, as presses would not follow it.
 */
export function useAmbientLoop(isRunning: boolean, durationMs: number): Animated.Value {
  const isSeen = useIsAmbientMotionSeen();
  const isAppHidden = useIsAppHidden();
  const isMotionReduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(0, NATIVE_VALUE));
  const shareRef = useRef(0);
  const isMoving = isRunning && isSeen && !isAppHidden && !isMotionReduced;

  useEffect(() => {
    if (!isMoving) return;
    return onEachStep(() => {
      shareRef.current = (shareRef.current + STEP_MS / durationMs) % 1;
      progress.setValue(shareRef.current);
    });
  }, [durationMs, isMoving, progress]);

  return progress;
}
