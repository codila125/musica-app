import { useEffect, useState, useSyncExternalStore } from 'react';

import type { SleepTimer } from '@/features/sleep-timer/sleep-timer.service';
import { getSleepTimer, subscribeToSleepTimer } from '@/features/sleep-timer/sleep-timer.store';

/** Fine enough for a smooth fade-out and a live countdown. */
const TICK_MS = 250;

export type SleepTimerClock = {
  readonly timer: SleepTimer;
  /** Refreshed every tick while a timed sleep runs. */
  readonly nowMs: number;
};

/** The current sleep timer, with a clock that ticks only while a timed sleep is counting down. */
export function useSleepTimer(): SleepTimerClock {
  const timer = useSyncExternalStore(subscribeToSleepTimer, getSleepTimer, getSleepTimer);
  const [nowMs, setNowMs] = useState(Date.now);

  useEffect(() => {
    setNowMs(Date.now());
    if (timer.kind !== 'timed') return;
    const interval = setInterval(() => setNowMs(Date.now()), TICK_MS);
    return () => clearInterval(interval);
  }, [timer]);

  return { timer, nowMs };
}
