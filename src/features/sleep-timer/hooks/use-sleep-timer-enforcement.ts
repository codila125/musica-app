import { useEffect } from 'react';

import {
  SLEEP_TIMER_OFF,
  sleepFadeFactor,
  sleepTimerAction,
} from '@/features/sleep-timer/sleep-timer.service';
import { setSleepTimer } from '@/features/sleep-timer/sleep-timer.store';
import { useSleepTimer } from './use-sleep-timer';

export type SleepTimerEnforcementOptions = {
  readonly isPlaying: boolean;
  /** Seconds. */
  readonly currentTime: number;
  /** Seconds, 0 while unknown. */
  readonly duration: number;
  readonly pause: () => void;
};

/** Pauses playback when the sleep timer runs out. Returns the volume share its fade-out leaves. */
export function useSleepTimerEnforcement({
  isPlaying,
  currentTime,
  duration,
  pause,
}: SleepTimerEnforcementOptions): number {
  const { timer, nowMs } = useSleepTimer();

  useEffect(() => {
    const action = sleepTimerAction(timer, {
      nowMs,
      isPlaying,
      positionSeconds: currentTime,
      durationSeconds: duration,
    });
    if (action === 'continue') return;
    if (action === 'pause') pause();
    setSleepTimer(SLEEP_TIMER_OFF);
  }, [currentTime, duration, isPlaying, nowMs, pause, timer]);

  return sleepFadeFactor(timer, nowMs);
}
