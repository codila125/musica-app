import { useCallback, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import { getLaunchIntroStatus, setLaunchIntroStatus } from './launch-intro.store';

/**
 * `entering`: the app waits, as loading it would make the animation stutter.
 * `holding`: everything stands still while the app loads behind it, then makes way.
 */
export type LaunchStage = 'entering' | 'holding' | 'played';

export type Launch = {
  readonly stage: LaunchStage;
  readonly enter: () => void;
  readonly finish: () => void;
};

/** Where the launch animation is. It plays once per cold start, and not when motion is reduced. */
export function useLaunchStage(): Launch {
  const isMotionReduced = useReducedMotion();
  const [stage, setStage] = useState<LaunchStage>(() =>
    isMotionReduced || getLaunchIntroStatus() === 'played' ? 'played' : 'entering',
  );
  const enter = useCallback(
    (): void => setStage((current) => (current === 'entering' ? 'holding' : current)),
    [],
  );
  const finish = useCallback((): void => {
    setLaunchIntroStatus('played');
    setStage('played');
  }, []);
  return { stage, enter, finish };
}
