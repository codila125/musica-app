import { SLEEP_TIMER_OFF, type SleepTimer } from './sleep-timer.service';

// In memory only: a sleep timer should not outlive the app session that set it.
const listeners = new Set<() => void>();
let current: SleepTimer = SLEEP_TIMER_OFF;

export function getSleepTimer(): SleepTimer {
  return current;
}

export function setSleepTimer(timer: SleepTimer): void {
  current = timer;
  for (const listener of listeners) listener();
}

export function subscribeToSleepTimer(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
