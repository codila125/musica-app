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
  const { timer, nowMs: tickMs } = useSleepTimer();
  // Android stops timers while the app is in the background, but playback still reports here.
  const nowMs = Math.max(tickMs, Date.now());

  useEffect(() => {
    const action = sleepTimerAction(timer, {
      nowMs,
      isPlaying,
      positionSeconds: currentTime,
      durationSeconds: duration,
    });
    if (action === 'continue') return;
    // Also when it ended during a call, or the music would start again by itself after it.
    pause();
    setSleepTimer(SLEEP_TIMER_OFF);
  }, [currentTime, duration, isPlaying, nowMs, pause, timer]);

  return sleepFadeFactor(timer, nowMs);
}
